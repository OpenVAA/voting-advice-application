---
phase: 246-question-editor
plan: 03
subsystem: app-shared admin row schemas and question interchange format
tags: [ordering, fractional-keys, tdd, zod, interchange, csv]
requires: [246-01, 246-02]
provides:
  - "sort_order as any finite number in AdminQuestionCategoryRowSchema, AdminQuestionRowSchema and the interchange format (version stays 1)"
  - "AdminChoiceSchema, AdminChoice, AdminQuestionEditorRowSchema, AdminQuestionEditorRow, ADMIN_QUESTION_EDITOR_COLUMNS, AdminQuestionFields from @openvaa/app-shared"
  - "table codec `number` for sort_order and the issue code invalid_number"
affects: [246-04, 246-05, 246-07, 247]
tech-stack:
  added: []
  patterns: ["editor row = strict list row .extend() with the editor's columns; select string derived from the schema shape"]
key-files:
  created:
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-03-e2e.md
  modified:
    - packages/app-shared/src/data/schemas/questionAdmin.schema.ts
    - packages/app-shared/src/data/schemas/questionAdmin.schema.test.ts
    - packages/app-shared/src/data/interchange/questionInterchange.schema.ts
    - packages/app-shared/src/data/interchange/questionInterchange.schema.test.ts
    - packages/app-shared/src/data/interchange/questionInterchangeTable.ts
    - packages/app-shared/src/data/interchange/questionInterchangeTable.test.ts
    - packages/app-shared/src/data/interchange/questionInterchangeErrors.ts
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-applied-versions.txt
decisions:
  - "The integer table codec and OptionalIntegerSchema are replaced, not kept beside the new ones: sort_order was their only user, and format_version is read apart with INTEGER_PATTERN"
  - "NUMBER_PATTERN = /^-?(\\d+\\.?\\d*|\\.\\d+)([eE][-+]?\\d+)?$/ plus Number.isFinite: '1.0' now reads as 1, '1e999' overflows and is refused with invalid_number"
  - "QUESTION_INTERCHANGE_VERSION stays 1: the change only widens what a file may carry"
metrics:
  duration: ~25 min
  completed: 2026-12-14
  tasks: 2
  files: 9
---

# Phase 246 Plan 03: Fractional sort_order and the question editor contract Summary

`sort_order` is now any finite number in the admin row schemas, the interchange JSON schema and its CSV table form. NaN and ±Infinity are refused, and an unreadable cell answers the new code `invalid_number`. The format version stays 1. The editor gets one strict row schema, `AdminQuestionEditorRowSchema`, which is the list row plus `custom_data`, `allow_open` and `required`, and one write shape, `AdminQuestionFields`. 246-05 and 246-07 build against these.

## Task 1: Admin row schemas (RED `d77d3b446`, GREEN `656850dba`)

- **RED:** 12 new cases fail.
  - Category and question rows accept `sort_order` 1.5, −0.25, 1e-7, 3 and null. The 1.5 case was inverted.
  - Rows refuse NaN, Infinity and −Infinity.
  - `AdminChoiceSchema` keeps a numeric id and an unknown `color` key.
  - The editor row parses `custom_data` `{ allowOpen, infoSections }`, `allow_open` true and `required` null.
  - The editor row refuses an unknown key and an array `custom_data`.
  - `ADMIN_QUESTION_EDITOR_COLUMNS === ADMIN_QUESTION_COLUMNS + ',custom_data,allow_open,required'`.
- **GREEN:** 41 of 41 pass.
  - `sort_order: z.number().nullable()`.
  - `AdminChoiceSchema` and `AdminChoice` are exported.
  - `AdminQuestionEditorRowSchema = AdminQuestionRowSchema.extend({ custom_data: z.record(z.string(), z.unknown()).nullable(), allow_open, required })` stays strict.
  - `ADMIN_QUESTION_EDITOR_COLUMNS` is added.
  - `AdminQuestionFields` is a `Partial<Pick<…>>` of the 13 writable columns.
  - The module doc names the editor row and the write shape. The schemas barrel already re-exported the file.
- **Acceptance greps:** the export count is 3, and the forbidden-key count in `AdminQuestionFields` is 0.

## Task 2: Interchange (RED `fbccd135b`, GREEN `15d8e6385`)

- **RED:** 16 new cases fail.
  - **JSON:** category 0.5 and question 1e-7 parse. 3 and −1.25 parse. NaN, ±Infinity and `"1"` are refused with `invalid_type` at `['questions', 0, 'sort_order']`.
  - **Cells:** `0.5`, `-1.25`, `1e-7`, `1E3`→1000, `.5` and `1.0`→1 are read.
  - **Refused cells:** `abc`, `1e999`, `Infinity`, `NaN`, `1,5`, `007x` and `1.2.3` → `invalid_number` at row 1, column `sort_order`.
  - **CSV round trip:** a category key 0.30000000000000004 and a question key −1e-7 come back exactly.
  - **Guards that pass already (regression pins):** `007`→7, `format_version` `1.5`→`invalid_integer`, and an election round `[1.5]` refused.
- **GREEN:**
  - `OptionalFiniteNumberSchema = z.number().optional()` is used for both `sort_order` keys.
  - `'invalid_number'` is in `INTERCHANGE_ERROR_CODES` and its doc.
  - `Codec` is `'text' | 'boolean' | 'number' | 'json'`.
  - `sort_order: { codec: 'number', kinds: BOTH }`.
  - The `number` case answers `{ value: Number(cell) }` when `NUMBER_PATTERN` matches and the value is finite, else `invalid_number`.
  - The table module doc and the reader doc name the new rule and the code.
  - `encodeCell` is unchanged, because `String(n)` is the shortest round-trip form and emits only forms the pattern reads (`1e-7`, `1e+21`).
- **Acceptance greps:**
  - The `codec: 'number'` count is 1.
  - The `OptionalFiniteNumberSchema` count is 3.
  - The `QUESTION_INTERCHANGE_VERSION` line is unchanged.
  - `fixtures/allQuestionTypes.v1.json` still parses and round-trips, through the existing fixture cases.

## Gates

| Gate | Exit |
|------|------|
| `npx vitest run src/data/interchange src/data/schemas` (13 files, 324 tests) | 0 |
| `yarn workspace @openvaa/app-shared test:unit` (566 tests) | 0 |
| `yarn workspace @openvaa/app-shared typecheck` | 0 |
| `yarn workspace @openvaa/dev-seed test:unit` (1361 tests) | 0 |
| `yarn build` | 0 |
| `yarn workspace @openvaa/frontend check` (4277 files, 0 errors, 0 warnings) | 0 |
| eslint on every touched file | 0 |

## Targeted E2E (HEAD `15d8e6385`, baseline 245-full)

| Project | Total/passed | Delta | ADDED/REMOVED |
|---------|--------------|-------|---------------|
| admin-questions | 42/42 | 0 | none |

The wrapper exited 0, the run is not void, the applied-versions verdict is OK (00001…00036), and `project-pins.mjs` exited 0. The wrapper totals 44 because they include 2 setup-dependency tests. Evidence: `evidence/246-03-e2e.md`, commit `aea6ce3db`.

## Items for 247

- `invalid_number` needs a message in 247's import catalogue (`adminApp.import.json`). This plan adds only the code. No consumer of the codes exists in `apps/` yet.
- A fractional `sort_order` in an imported file can be written only after 00037 (246-04) makes the column `double precision`. `fromStoredRows.ts` and `toBulkImportItems.ts` pass the value through unchanged.

## Commits

- `d77d3b446` test(246-03): failing fractional sort_order and editor row cases [package]
- `656850dba` feat(246-03): fractional sort_order and the question editor row [package]
- `fbccd135b` test(246-03): failing finite-number interchange sort_order cases [package]
- `15d8e6385` feat(246-03): interchange sort_order as a finite number [package]
- `aea6ce3db` docs(246-03): targeted E2E evidence

## Deviations from Plan

1. **[Rule 1 - Bug] The RED commit `d77d3b446` was not Prettier-formatted.** Lint-staged left 3 lines unwrapped. The formatting fix landed in the GREEN commit `656850dba`, and the final tree passes `prettier --check`.
2. **[Rule 1 - Dead code] Replaced instead of added.** The plan adds a `'number'` codec "beside" the integer one and `OptionalFiniteNumberSchema` "beside" `OptionalIntegerSchema`. `sort_order` was the only user of both, so keeping them would leave an unused constant and a dead `switch` case. The `format_version` cell keeps its own `INTEGER_PATTERN` read and still answers `invalid_integer`. The `Decoded` union now names `invalid_number` in place of `invalid_integer`.
3. **[Rule 1 - Test fix] The `election_rounds` guard passes `[1.5]`, not `1.5`.** The first draft, before the RED commit, passed a bare number to an array schema, which is refused for the wrong reason.
4. **Cell `1.0` now reads as 1.** The old test refused it as `invalid_integer`. It is a valid decimal, and the inverted case asserts 1.
5. **E2E count reading.** The plan's "green at 42" is the project's own count. The wrapper's 44 includes 2 setup-dependency tests, and `project-pins.mjs` reports 42 against a baseline of 42.

The 246-01 catalogue key-comparison check was not reused in this plan.

## TDD Gate Compliance

`test(246-03)` comes before `feat(246-03)` for both tasks (d77d3b446 → 656850dba; fbccd135b → 15d8e6385). No refactor commit was needed.

## Known Stubs

None.

## Threat Flags

None. T-246-08 is covered by the finite check with a coded issue and a unit case for each of NaN, Infinity and overflow. T-246-09 is covered by the strict editor row and the unknown-key case. T-246-10 is covered by `AdminQuestionFields`, which cannot name `draft`, `external_id`, `updated_at` or `id`.

## Self-Check: PASSED

- All five commits are present in `git log`.
- All files in key-files exist on disk.
