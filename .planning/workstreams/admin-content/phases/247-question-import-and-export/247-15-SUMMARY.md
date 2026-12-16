---
phase: 247-question-import-and-export
plan: 15
subsystem: admin-questions-import
tags: [import, export, xlsx, supply-chain, e2e, playwright]
requires:
  - phase: 247-17
    provides: "ExportDialog with the unserved-locales banner, the import/export E2E block and the 247-17-green baseline"
provides:
  - "xlsx.ts: readXlsxRows (untrimmed text cells, numbers as their file text, date cells refused) and writeXlsxBlob (every cell a text cell), XLSX_MIME_TYPE"
  - "readImportFile reads .xlsx and its MIME type; IMPORT_ACCEPT includes both; file line file.readXlsx"
  - "exportBlob(document, 'xlsx', options), async for every format, writing the same table rows as CSV"
  - "Export dialog: Excel (XLSX) first and chosen by default, Columns for XLSX and CSV, Download loading while the file is built"
  - "E2E step expectDefaultFormat and chooseFormat('xlsx'); one XLSX round-trip test"
affects: [247-16]
tech-stack:
  added: ["read-excel-file 9.3.25 (exact pin)", "write-excel-file 4.1.9 (exact pin)"]
  patterns:
    - "Third-party file library reached only through await import() inside one wrapper module, run with worker: false"
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/import/xlsx.ts
    - apps/frontend/src/lib/admin/questions/import/xlsx.test.ts
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-15-packages.md
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-15-measure.json
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-15-e2e.md
  modified:
    - apps/frontend/package.json
    - yarn.lock
    - apps/frontend/src/lib/admin/questions/import/readImportFile.ts
    - apps/frontend/src/lib/admin/questions/import/readImportFile.test.ts
    - apps/frontend/src/lib/admin/questions/import/writeExportFile.ts
    - apps/frontend/src/lib/admin/questions/import/writeExportFile.test.ts
    - apps/frontend/src/lib/admin/questions/import/importMessages.ts
    - apps/frontend/src/lib/admin/questions/import/importMessages.test.ts
    - apps/frontend/src/lib/admin/questions/import/components/ExportDialog.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ExportDialog.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/import/components/ExportDialog.type.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportDialog.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/page.svelte.test.ts
    - tests/tests/fixtures/admin/adminQuestionImport.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
key-decisions:
  - "read-excel-file 9.3.25 and write-excel-file 4.1.9 at exact pins, approved by the operator on 2026-12-16; both libraries run with worker: false, so no blob worker script and no CSP worker-src change is needed"
  - "A workbook's numbers are read through parseNumber as their exact text in the file; booleans become TRUE/FALSE; a date cell answers invalid_value with its data row and column; bytes that are no workbook answer unsupported_format (no new error code)"
  - "exportBlob is async for every format; the Export dialog awaits it inside onConfirm, so AdminDialog's own pending state shows Download loading"
requirements-completed: [IO-08]
duration: 45min
completed: 2026-12-16
---

# Phase 247 Plan 15: XLSX import and export Summary

**The admin exports the project's questions as an Excel workbook by default and imports it back as no changes: two exactly pinned, operator-approved libraries, loaded only when a workbook is read or written, keep every cell as text through the same table rules as CSV.**

- **Packages:** `read-excel-file` **9.3.25** (published 2026-12-07) and `write-excel-file` **4.1.9** (published 2026-12-08), both MIT, gitlab.com/catamphetamine, both with a `./browser` export, inside the 7-day age gate (`.yarnrc.yml` untouched). Approved by the operator on 2026-12-16 ("Approve both versions"). `yarn workspace @openvaa/frontend add ... --exact` wrote bare versions; the gate refused nothing; 28 packages added to the lock. No npm `xlsx`. See `evidence/247-15-packages.md`, which also lists the transitive dependencies.
- **Read:** `readXlsxRows(file)` reads the first sheet with `trim: false`, `parseNumber: (text) => text` and `worker: false`, drops all-empty rows, and answers `{ header, rows }` of strings; `readImportFile` sends `[header, ...rows]` to `parseQuestionImportTable` (no delimiter, so the decimal-comma rule stays CSV-only), with the same empty and too-many-rows refusals as CSV.
- **Write:** `exportBlob(doc, 'xlsx', { locales, expansion })` flattens with `flattenQuestionTable` (the table layer's apostrophe escape included) and writes every cell `type: String`, header row frozen.
- **Dialog:** format order XLSX, CSV, JSON; XLSX chosen on every open and autofocused; the Columns select shows for XLSX and CSV.

## Worker choice

Both libraries spawn blob-URL workers by default. Both run here with `worker: false` (single-threaded): files are capped at 5 MB before parsing, the unit tests run under jsdom without workers, and no `worker-src blob:` CSP allowance is needed.

## Bundle

- `node $P247/scripts/measure.mjs apps/frontend` → `evidence/247-15-measure.json` (voter JS 89 files, 2,290,739 B raw / 670,310 B gzip; admin-only static JS 51 files, 483,946 B / 154,073 B).
- The libraries are two lazily loaded chunks, reached only by `import()` from the questions route node (`nodes/40`): reader `Cp5sk5Lb.js` (68,190 B raw, 19,271 B gzip) and writer `aYUz7tzt.js` (73,664 B raw, 20,366 B gzip). Neither is in the voter closure or in any admin node's static imports.
- `node $P247/scripts/voter-grep.mjs apps/frontend excel xl/worksheets sharedStrings spreadsheetml saxen`: no voter file for any marker; `spreadsheetml` is found only in admin node 40, as the `XLSX_MIME_TYPE` constant of `IMPORT_ACCEPT`, not library code.
- `command grep -rn "from 'read-excel-file\|from 'write-excel-file" apps/frontend/src` prints nothing.

## Task Commits

| Task | Commit | Message |
|---|---|---|
| 1 | `8d68bbb15` | docs(247-15): XLSX package resolution |
| 2 | `517fa2583` | feat(247-15): XLSX import and export |
| 3 | `193ca1edf` | test(247-15): XLSX round trip |
| 3 | `c5e6fc437` | docs(247-15): targeted E2E |

## Unit tests (red, then green)

| Command | Red | Green |
|---|---|---|
| `npx vitest run src/lib/admin/questions/import/xlsx` | no module `./xlsx` (no tests) | `Tests 5 passed (5)` |
| `npx vitest run src/lib/admin/questions/import/readImportFile` | `Tests 6 failed \| 15 passed (21)` | `Tests 21 passed (21)` |
| `npx vitest run src/lib/admin/questions/import/writeExportFile` | `Tests 1 failed \| 7 passed (8)` | `Tests 8 passed (8)` |
| `npx vitest run src/lib/admin/questions/import/components/ExportDialog` | `Tests 5 failed \| 10 passed (15)` | `Tests 15 passed (15)` |
| `npx vitest run src/lib/admin/questions/import/importMessages` | `Tests 1 failed \| 171 passed (172)` | `Tests 172 passed (172)` |

The new "keeps the Columns select for CSV" test passed on its first run, because CSV already had Columns; it guards the change of the condition to `format !== 'json'`. Whole suites at the end: frontend `src/lib/admin/questions/import` + `src/routes/admin/(protected)/questions` 28 files, 634 passed.

## E2E

See `evidence/247-15-e2e.md`.

- Red: `tests/e2e-runs/247-15-red` (exit 1), with a planted wrong extension (`.csv`) at the test's end. Every earlier step passed, the import's no-changes preview included.
- Green: `tests/e2e-runs/247-15-green` via `$HOLD`, exit 0, admin-questions **92/92**, run total 94/94, no void marker, applied versions `verdict=OK`.
- Delta: **+1** against `247-17-green` (91); +26 against `246-full` (66) by arithmetic. `project-pins.mjs ... --baseline tests/e2e-runs/247-17-green` exit 0.
- New title: `import and export › import: a project exported as XLSX, the default format, imports back with no changes`
- **247-16 must add admin-questions +1 (247-15) to its expected full-run counts (admin-questions 92).**

## Gates (exit codes)

- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings
- `yarn assert:admin-kit-markup`, `yarn assert:comment-hygiene`, `yarn assert:unit-coverage`, `yarn assert:i18n-catalog-namespaces`: 0
- `yarn build`: 0
- `npx tsc -p tests --noEmit`: 0; eslint and prettier clean on all touched files
- Staged-path guard printed nothing on every commit; `command grep -n '"xlsx"' apps/frontend/package.json` prints nothing

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The XLSX file line in `importMessages.ts`**
- **Found during:** Task 2, step 3.
- **Issue:** `fileLine` knew only JSON and CSV, so a parsed workbook would have been worded as a CSV with commas. The key `file.readXlsx` already existed in all seven locales.
- **Fix:** an `xlsx` branch in `fileLine`, with a unit test seen red first. The file is not in the plan's list.
- **Commit:** `517fa2583`.

**2. [Rule 3 - Blocking] Tests of other components that pinned the old defaults**
- `ImportDialog.svelte.test.ts` pinned the old `accept` string, and the questions page test expected the exported file to end in `.csv`. Both follow the new defaults (the `.xlsx` accept entries, an `.xlsx` file). Neither file is in the plan's list.
- **Commit:** `517fa2583`.

**3. [Plan wording] `exportBlob` became async for every format**
- The XLSX writer is loaded on demand, so `exportBlob` returns `Promise<Blob>`. Its JSON and CSV tests now await it.

**4. [Plan wording] Red E2E against a wrong expected extension**
- Task 2's dialog change was already on the branch, so the plan's second red option applied.

No message key was missing. None was added.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register: T-247-SC (operator checkpoint, exact pins, age gate kept, no npm `xlsx`), T-247-57 (5 MB refusal before parsing, row cap after, parsing in the browser only), T-247-58 (every cell written `type: String` plus the table escape, round-trip tested with `'=SUM(1)`), T-247-59 (dynamic imports only, voter-grep clean).

## Self-Check: PASSED
