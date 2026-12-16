---
phase: 247-question-import-and-export
plan: 03
subsystem: interchange-codec
tags: [csv, dotted-columns, columns-setting, patch-mode, round-trip, app-shared, dev-seed]
requires:
  - phase: 247-02
    provides: "cell escape, clear token, patch-mode token reading, decimal comma, unserved-locale notice"
provides:
  - "questionInterchangePaths.ts: parseDottedColumn, expandObjectPaths, getPath, setPath, isSafePathKey, isEqualJson; types QuestionTablePathRoot, QuestionTableDottedColumn, QuestionTablePathValue"
  - "flattenQuestionTable options.expansion: 'default' | 'all' | 'none' (type QuestionTableExpansion)"
  - "readQuestionTableRows(rows, { mode: 'patch' | 'document', locales, delimiter }) -> QuestionTableRowsResult with QuestionTableRowRead { kind, row, item, columns, paths, empty }"
  - "fixture dottedColumns.csv"
affects: [247-04, 247-06, 247-09, 247-11, 247-15]
tech-stack:
  added: []
  patterns:
    - "Choice columns parsed from the right; object paths split on every dot; dotted/empty/unsafe keys stay in the JSON cell"
    - "One internal readTable for both modes; unflatten folds dotted values, the row reader leaves them apart"
key-files:
  created:
    - packages/app-shared/src/data/interchange/questionInterchangePaths.ts
    - packages/app-shared/src/data/interchange/questionInterchangePaths.test.ts
    - packages/app-shared/src/data/interchange/fixtures/dottedColumns.csv
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-03-e2e.md
  modified:
    - packages/app-shared/src/data/interchange/questionInterchangeTable.ts
    - packages/app-shared/src/data/interchange/questionInterchangeTable.test.ts
    - packages/app-shared/src/data/interchange/index.ts
    - packages/dev-seed/tests/cli/resolve-template.test.ts
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-applied-versions.txt
key-decisions:
  - "`mode` moved off QuestionTableOptions onto QuestionTableRowsOptions; unflattenQuestionTable reads documents only and readQuestionTableRows defaults to patch"
  - "Under None, name/short_name/info are JSON item columns of the same names; any reader accepts a JSON localized cell and per-locale columns together, refusing a locale given differently with conflicting_value"
  - "A choice label moves to dotted columns only when it is a non-empty locale object and the question's choice ids do not collide on String(); otherwise the label stays in the cell"
  - "Under All, a JSON cell whose keys all moved to leaf columns is written empty; an empty object stays as `{}`"
  - "readQuestionTableRows fails the whole table on any issue (same shape as unflatten); in patch mode a dotted choice id missing from the row's cell is no issue"
  - "A dotted column with an unsafe segment (__proto__, constructor, prototype) is refused at the header with invalid_value; setPath throws on one as a second guard"
requirements-completed: []
duration: 45min
completed: 2026-12-15
---

# Phase 247 Plan 03: Dotted-path columns, the Columns setting and the patch row reader Summary

**The table form now writes and reads dotted-path columns (`choices.<id>.label.<locale>`, `choices.<id>.normalizableValue`, `custom_data.*`, `settings.*`, `color.*`). `flattenQuestionTable` takes a Columns setting (Default / All / None), and every setting reads back to the same document for every fixture question type, job keys included. A new `readQuestionTableRows` gives the import one read per row: the item, its columns, its dotted values unfolded, and its present-but-empty cells.**

## Performance
- Started 2026-12-15T14:58Z and completed about 15:45Z (about 45 min, including the 9-minute targeted E2E run).
- 2 tasks and 3 commits (2 code, 1 evidence); 9 files created or modified.

## Task Commits
1. **Task 1: path helpers, flatten with the Columns setting** (plus the document-mode dotted read, see Deviations) `8d8f48924`
2. **Task 2: patch row reader, `empty`, conflicts, fixture, round trips, dev-seed** `017dd1d5b`
3. **Task 2 step 6: targeted E2E evidence** `e0d0e89ef`

## Exports
- **From `questionInterchangePaths.ts`:**
  - `parseDottedColumn`, `expandObjectPaths`, `getPath`, `setPath` (which returns a copy and throws on an unsafe segment), `isSafePathKey` and `isEqualJson`.
  - The types `QuestionTablePathRoot`, `QuestionTableDottedColumn` and `QuestionTablePathValue`. In a `QuestionTablePathValue`, `path` is relative to its root: `[choiceId, 'label', locale]`, `[choiceId, 'normalizableValue']` or the object key path.
- **From the table module:**
  - The types `QuestionTableExpansion`, `QuestionTableRowsOptions`, `QuestionTableRowRead` and `QuestionTableRowsResult` (`{ success: true; rows; notices; version } | { success: false; issues }`).
  - The function `readQuestionTableRows`.
  - All of these are re-exported from `interchange/index.ts`.

## Layout rules per setting
| Setting | Localized fields | Choices cell | Dotted columns |
|---------|------------------|--------------|----------------|
| `default` | `<field>.<locale>` for every locale, even when empty | ids, order and `normalizableValue` | `choices.<id>.label.<locale>` for every locale |
| `all` | as Default | ids and order only | as Default, plus `choices.<id>.normalizableValue`, `custom_data.<path>`, `settings.<path>` and `color.<key>` (each a JSON leaf) |
| `none` | JSON columns `name`, `short_name`, `info` | the full choices | none |

- **Header:**
  - The fixed columns keep their order, and dotted columns follow their root column.
  - The choice-label columns are the union of `String(id)` over all questions, in first-seen order. For each id, the label columns for every locale come first, then `normalizableValue`.
  - On a category row, the choice and settings cells are empty.
- **What stays in a JSON cell:**
  - A plain-text label stays in the cell.
  - So does every choice of a question with colliding ids (`1` and `"1"`), under every setting.
  - Object keys that contain `.`, are empty or are unsafe stay in their JSON cell, and so do empty objects and arrays (arrays are leaves and are never expanded).
- **Cell encoding:** label cells go through `neutraliseCell` and `restoreCell`. `normalizableValue` uses the number codec, including the `;` decimal comma.

## Conflict and unknown-id rules (both modes unless noted)
- **`conflicting_value`:** raised when a dotted value disagrees with the row's JSON cell, with an earlier dotted column, or (for localized values) with a JSON `name`/`short_name`/`info` cell. It is also raised when a path step is not an object, and for any dotted choice column on a row whose cell holds two choices with the same `String(id)`. Its params are `{ column, cell: <root>, path: <column text> }`. Equal values are no issue.
- **`unknown_choice_id`:** raised in document mode only, when a non-empty choice column names an id the row's cell lacks, with `{ row, column, params: { id } }`. An empty such cell is no issue.
- **`cell_not_allowed_for_kind`:** raised for `choices.*` and `settings.*` on a category row.
- **Clear token:**
  - In patch mode the token is read only in choice-label cells.
  - In `custom_data.*`, `settings.*`, `color.*` and `normalizableValue` cells it is refused with `clear_not_allowed`.
  - Near misses are `near_clear_token`.
- **Locales:** a choice-label column follows the same locale rules as `name.<locale>`: `invalid_locale`, or, in patch mode, the unserved-locale drop and notice.
- **Issue columns:** `withRowAndColumn` maps an issue path of any depth to the longest key path a column set. For example, `choices.0.normalizableValue` maps to the dotted column that supplied it.

## `empty` (patch mode)
- **What it lists:** every present, empty cell of a column that the row's kind admits, in header order:
  - item keys, such as `color`;
  - localized cells as `<field>.<locale>`;
  - dotted cells by their column text.
- **What it never lists:**
  - `format_version`, `kind` or `external_id`;
  - question-only columns on a category row;
  - a choice column whose id the row neither holds in its cell nor names in a filled dotted column.
- **Document mode:** `empty` is `[]`.

## Red and green unit runs
| Step | Command | Red | Green |
|------|---------|-----|-------|
| Task 1 | `vitest run questionInterchangePaths.test.ts questionInterchangeTable.test.ts` | `Test Files 2 failed (2)  Tests 5 failed / 71 passed (76)` (paths module missing; Default/None/All flatten tests) | `src/data/interchange`: `Tests 221 passed (221)` |
| Task 2 | `vitest run src/data/interchange` | `Tests 20 failed / 251 passed (271)`, `TypeError: readQuestionTableRows is not a function` | `Tests 271 passed (271)` |
| Task 2 dev-seed | `vitest run tests/cli/resolve-template.test.ts` | not captured (the All and None cases were written after Task 1's `expansion` was already in the tree) | `Tests 30 passed (30)` after the `app-shared` build |

The document-mode behaviours of Task 2 were already green at its red step, because they landed with Task 1. These are the round-trip matrix, `unknown_choice_id`, the document-side `conflicting_value`, `cell_not_allowed_for_kind`, `invalid_locale` and `invalid_value`. See Deviation 1.

## Gates (exit codes)
| Gate | Exit |
|------|------|
| `app-shared` full `vitest run` (32 files, 706 tests) | 0 |
| `yarn workspace @openvaa/app-shared build` | 0 |
| `app-shared` lint and `tsc --noEmit` | 0 |
| `yarn workspace @openvaa/dev-seed typecheck` | 0 |
| `yarn workspace @openvaa/frontend check` (4504 files, 0 errors, 0 warnings) | 0 |
| `yarn assert:comment-hygiene` | 0 |
| prettier on the touched files | 0 |

## E2E evidence
- **Run:** `tests/e2e-runs/247-03-admin-questions`, at HEAD `017dd1d5b`, through `e2e-hold.sh`. The applied gate was OK.
- **Result:** wrapper exit 0 and not void. `admin-questions` passed 66 of 66 against a `246-full` baseline of 66, so the delta is 0 and no titles changed. `project-pins.mjs` exited 0.
- **Voter grep:** after the frontend build (exit 0), the string literals of the paths module appear in no voter chunk and no admin-only chunk.
- **Record:** `evidence/247-03-e2e.md`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The document-mode dotted read landed in Task 1's commit**
- **Found during:** Task 1.
- **Issue:** Once Default became the flatten default, every existing round-trip and refusal test wrote `choices.*` columns that the reader refused with `unknown_column`. Task 1's commit would have been red.
- **Fix:** Task 1's commit also contains the header vocabulary and the document-mode fold of dotted columns, including the conflict and unknown-id checks. Task 2 added the patch row reader, `empty`, the patch tests, the fixture, the round-trip matrix and dev-seed.
- **Commit:** `8d8f48924`

**2. [Rule 2 - Correctness] Unsafe dotted segments are refused at the header**
- `custom_data.__proto__.x` gives `invalid_value` (T-247-09) before any write. `setPath` also throws on one, as a second guard. `expandObjectPaths` writes residue keys with `defineProperty`, so a stored `__proto__` key stays data.

**3. [Rule 1 - Correctness] Flatten locales include the choice-label locales**
- A label locale that no `name`/`short_name`/`info` used would otherwise have had no column, and the label text would have been dropped.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- **T-247-09:** mitigated by header refusal with `invalid_value` and the `setPath` guard.
- **T-247-10:** mitigated because choice columns are parsed from the right and colliding ids refuse dotted columns.
- **T-247-11:** mitigated by the label-cell escape on write and the restore on read.

## Self-Check: PASSED

- All created files exist: `questionInterchangePaths.ts`, its test, `dottedColumns.csv` and `247-03-e2e.md`.
- Commits `8d8f48924`, `017dd1d5b` and `e0d0e89ef` are in `git log` and on `origin/feat/admin-content-editing`.
