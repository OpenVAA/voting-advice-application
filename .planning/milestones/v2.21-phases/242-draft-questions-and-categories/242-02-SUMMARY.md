---
phase: 242-draft-questions-and-categories
plan: 02
subsystem: frontend
tags: [sveltekit, local-adapter, static-data, drafts, vitest]
requires: []
provides:
  - "LocalServerDataProvider.getQuestionData drops draft categories, draft questions, questions of a draft category and orphaned questions on every load, before the scope filter"
  - "module-level isDraft (strict boolean) and withoutDrafts helpers with TSDoc"
affects: [242-03]
tech-stack:
  added: []
  patterns:
    - "An unconditional visibility pass first, then the optional scope filter, so a parent's exclusion wins over a child's own scope"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/server/api/adapters/local/dataProvider/localServerDataProvider.ts
    - apps/frontend/src/lib/server/api/adapters/local/dataProvider/localServerDataProvider.test.ts
key-decisions:
  - "Only the boolean `true` marks a draft (`'draft' in row && row.draft === true`), as in the database where the column is boolean; a string `\"true\"` in hand-written data leaves the row visible (T-242-10, accepted)"
  - "The orphan drop moved out of the scope-only branch: a question whose category is not returned is dropped on every call, because DataRoot.getQuestionCategory throws on it"
  - "`filter` is a nested function declaration (the repo's func-style rule refuses a const arrow there)"
requirements-completed: [MODEL-02]
duration: 25min
completed: 2026-12-12
---

# Phase 242 Plan 02: Local adapter draft parity Summary

**The server-side local adapter now applies the `get_questions` draft rule and the orphan drop on every question load, with and without scope options, proven by red-first unit cases and a negative control.**

## What was built

- `isDraft(row: object)` and `withoutDrafts({ categories, questions })`, module-level with TSDoc, in `localServerDataProvider.ts`.
- `getQuestionData` always passes a filter: `withoutDrafts` first, then, when `electionId`, `constituencyId` or `electionRound` is given, the existing scope logic (`appliesTo`, `filterData` by `categoryId`) on its result. `warnIfUnsupported`, `assertNonEmpty` and `appliesTo` are unchanged.

## TDD record

**Red run** (`evidence/242-02-red.txt`, before the adapter change): 9 of 15 failed —

- the three new cases: "hides draft categories, draft questions, questions of a draft category and orphaned questions without a filter", "hides the same rows when a scope filter keeps every row by scope", "hides a question of a draft category even when its own scope keeps it";
- "returns everything without a filter" (sees the hidden rows), as the plan predicted;
- **deviation from the plan's prediction:** the five other existing scoped cases ("filters by `electionId` …", "filters by `constituencyId` …", "filters by `electionRound` …", "applies all three filters as a conjunction", "accepts an array of constituency ids …") were red as well. They assert exact id lists, and today's scoped branch returns `catDraft`, `qDraft` and (for `c1`) `qInDraftCat`. None of them was changed: they go green with the fix, which is the plan's "seven existing cases stay green unchanged" criterion. The two `rejects an empty id array` cases stayed green throughout.

**Green:** 15/15 passed.

**Negative control:** `isDraft` temporarily returning `false` → the same 9 cases red (`Tests 9 failed | 6 passed (15)`); restored from a copy → 15/15 green.

## Fixtures added

`catDraft` (`draft: true`) holding `qInDraftCat` (`draft: false`, `constituencyIds: ['c1']`); `qDraft` (`draft: true`), `qDraftFalse` (`draft: false`) and `qDraftString` (`draft: 'true'`) in `catAll`; `qOrphan` in `catMissing`. `ALL_QUESTIONS` gained only `qDraftFalse` and `qDraftString`; a `HIDDEN` list names the four rows never returned.

## Gates

- `npx vitest run …/localServerDataProvider.test.ts`: 15/15
- `npx eslint` on both files: 0 problems (after the func-style fix)
- `yarn assert:adapter-casts`: 0 violations; no `as` assertion added (the key is narrowed with `'draft' in row`)
- `yarn assert:comment-hygiene`: 0 violations
- `prettier --check`: clean
- `yarn workspace @openvaa/frontend typecheck`: 0 errors; `turbo run typecheck --env-mode=loose`: 25/25 (see 242-01 SUMMARY for the strict-env Deno certificate issue)

## Code-review checklist disposition (data adapter, TypeScript)

- Strict TypeScript, no `any`, no cast: pass
- Exported or module-level helpers documented with TSDoc: pass (`isDraft`, `withoutDrafts`)
- Comment hygiene (present tense, `see phase 242` only): pass
- Adapter parity with the Supabase path (`get_questions` + `_getQuestionData` orphan drop): pass, the rule is stated in `withoutDrafts`' TSDoc
- Localization / accessibility / Svelte context rules: not applicable (no UI, no component)

## E2E disposition

`grep -rn "dataAdapter" tests/ --include=*.ts` prints nothing: no Playwright project configures the local adapter, so this plan has no targeted browser run (242-RESEARCH A2 confirmed). The phase's full run (242-03) covers the tree as a whole.

## Commits

- `27ba377e6` `fix(242-02): local adapter hides draft and orphaned questions on every load` — test and fix together, after the red run was recorded (the plan's Task 1 does not commit a red file on its own)
