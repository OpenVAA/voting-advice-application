---
phase: 247-question-import-and-export
plan: 09
subsystem: admin-questions-import
tags: [import, export, i18n, browser-file-io, csv, json]
requires:
  - phase: 247-04
    provides: "parseQuestionImportJson, parseQuestionImportTable, QuestionImportParseResult"
  - phase: 247-06
    provides: "IMPORT_PLAN_ISSUE_CODES, IMPORT_NOTICE_CODES, ImportIssue, ImportNotice, FieldChange"
  - phase: 247-08
    provides: "commit reply types stale / refusedAnswers / refusedInvalid / forbidden / failed"
provides:
  - "readImportFile.ts: readImportFile, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, IMPORT_ACCEPT; types ImportFileRead, ImportSeparator, ReadImportFileOptions"
  - "writeExportFile.ts: exportFileName, exportBlob, downloadBlob; type ExportTableOptions"
  - "importMessages.ts: issueMessage, noticeMessage, commitRefusalKey, changeLabel, fileLine; types ImportMessageContext, ImportCommitRefusal"
  - "readinessMessages.ts: inSentence exported"
affects: [247-11, 247-12, 247-16]
tech-stack:
  added: []
  patterns:
    - "Per-code parameter tables typed as Record<code, fn> over every code, so a new code fails to compile until mapped, and a test fails until it has a catalogue message"
    - "Message keys built only from typed codes (TranslationKey template literals); file values reach messages only as parameters"
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/import/readImportFile.ts
    - apps/frontend/src/lib/admin/questions/import/readImportFile.test.ts
    - apps/frontend/src/lib/admin/questions/import/writeExportFile.ts
    - apps/frontend/src/lib/admin/questions/import/writeExportFile.test.ts
    - apps/frontend/src/lib/admin/questions/import/importMessages.ts
    - apps/frontend/src/lib/admin/questions/import/importMessages.test.ts
  modified:
    - apps/frontend/src/lib/admin/questions/readinessMessages.ts
key-decisions:
  - "[Phase 247] An import file's type is decided by its extension (.json/.csv), and by its MIME type only when the name has no known extension, so a CSV a Windows browser reports as application/vnd.ms-excel is still read"
  - "[Phase 247] The import row cap counts a CSV's non-blank records below the header and a JSON file's items in both collections; a whitespace-only file is file.empty"
  - "[Phase 247] Issue location: a column gives 'Column {column}:', a JSON issue (no row) with a path gives 'At {path}:' with 1-based indices, anything else the message alone; a notice with a column takes the column prefix too"
  - "[Phase 247] The {field} of clear_required / clear_not_allowed / emptyOverStored / clearOnEmptyStored is the field's form label (with language or choice id), read from params.field, else the column, else the JSON path; a category's name is adminApp.questions.fields.name, a question's adminApp.questions.editor.fields.name"
  - "[Phase 247] draftIgnored words its kind with the row kind label and its status with adminApp.questions.status.draft / .visible, both lower-cased in sentence by the readiness rule; no new catalogue keys"
requirements-completed: []
duration: 25min
completed: 2026-12-15
---

# Phase 247 Plan 09: Browser file layer and import messages Summary

**The browser can now read an import file within the 5 MB / 5,000-row limits into a patch with its file-line facts, write either export format and download it under `{project}-questions-{YYYY-MM-DD}.{ext}`, and word every interchange code, plan code, notice and commit refusal as one localized sentence with its location. Every code is mapped by a table the compiler checks, and the catalogue coverage is a test.**

## Performance
- Started at about 17:24Z and finished at about 17:50Z.
- 2 tasks, 2 code commits; 6 files created, 1 modified.

## Task Commits
1. **Task 1: read import files, write export files:** `a998f25b2`
2. **Task 2: messages for every code:** `aa066bcc3`

## Exports and limits
- **`readImportFile(file, { locales })`** answers one of three results.
  - `{ type: 'refused', key, params? }`, checked in this order:
    1. `file.missing` when no file is chosen.
    2. `file.wrongType` for a type other than JSON or CSV.
    3. `file.tooLarge { maxMb: 5 }` when `size > MAX_IMPORT_BYTES`, checked before any byte is read.
    4. `file.empty` for zero bytes, a whitespace-only JSON file, or a CSV with no non-blank record.
    5. `file.tooManyRows { maxRows: 5000 }` when there are more than `MAX_IMPORT_ROWS` data rows, checked after decoding and before the parse.
  - `{ type: 'fileIssues', issues }` for `not_utf8`, `unclosed_quote`, `not_an_object` (text that is not JSON), or the parse's document-level refusal (for example `missing_column`).
  - `{ type: 'parsed', fileName, format, version?, separator?, rows, result }`.
    - `separator` is `comma`, `semicolon` or `tab`.
    - `version` comes from the patch.
- **`IMPORT_ACCEPT`** is `['.json', '.csv', 'application/json', 'text/csv']`. The XLSX plan extends it.
- **`exportFileName(projectName, ext, now, timeZone?)`** builds the name like this:
  - The name is lower-cased.
  - Letters and digits of any script are kept (`\p{L}\p{N}`). Each run of anything else becomes one `-`.
  - Dashes are trimmed from both ends.
  - It is cut to 40 code points, then trailing dashes are trimmed again.
  - If nothing is left, the name is `project`.
  - The date comes from `Intl.DateTimeFormat('en-CA', { timeZone })` parts. For example, `Kuntavaalit 2027 — Helsinki` at 23:30Z in `Europe/Helsinki` gives `kuntavaalit-2027-helsinki-questions-2026-12-16.csv`.
- **`exportBlob(document, format, options?)`** writes one of two forms.
  - JSON: `JSON.stringify(doc, null, 2) + '\n'`, as `application/json`.
  - CSV: `writeCsv(flattenQuestionTable(doc, { locales, expansion }))`, as `text/csv;charset=utf-8`. It has a BOM, CRLF line ends, and a `name.<locale>` column for every locale given. A stored `=x` is written `'=x`.
- **`downloadBlob(blob, fileName)`** must run in the browser. It works in four steps:
  1. Create an object URL.
  2. Append a hidden `<a download>`.
  3. Click it.
  4. Remove the link and revoke the URL. Step 4 runs in a `finally`.

## Parameter mapping (RESEARCH Pitfall 12)
| Code | Message params ← source |
|------|------------------------|
| `ragged_row` | `count` ← `params.actual`, `expected` ← `params.expected` |
| `duplicate_external_id`, `duplicate_reference` | `id` ← `params.external_id` |
| `unresolved_reference`, `duplicate_choice_id`, `unknown_choice_id` | `id` ← `params.id` |
| `invalid_locale` | `locale` ← `params.locale` (the code itself: it is not a known language) |
| `unsupported_version` | `version` ← `params.version` |
| `unknown_key`, `forbidden_key` | `key` ← `params.key`, else the last string key of the path |
| `missing_column`, `unknown_column`, `duplicate_column` | `column` ← `params.column`, else `issue.column` |
| `cell_not_allowed_for_kind` | `kind` ← `params.kind` worded by `ctx.kindLabel`, else `row.kindQuestion`/`row.kindCategory` in sentence |
| `conflicting_value` | `column`, `cell`, `path` ← params |
| `missing_external_id` | `item` ← `row.locationJson { position: index + 1, collection }` from the path |
| `clear_required`, `clear_not_allowed` | `field` ← form label from `params.field`, else the column, else the path's field (+ locale) |
| `near_clear_token` | `token` ← `#CLEAR` |
| `not_ready` | `reasons` ← `readinessReasonList(params.reasons)` |
| `refused_category` | `category` ← `params.category` |
| `emptyOverStored`, `clearOnEmptyStored` | `field` ← form label of `params.field` with `params.locale`; `token` ← `#CLEAR` |
| `draftIgnored` | `kind` in sentence; `status` ← `questions.status.draft` / `.visible`, in sentence |
| `newPublished` | `whenClause` ← `notices.whenNow` or `notices.whenCategory { category }` |
| `unservedLocales` | `languages` ← the codes named by `localeNames`, joined with `Intl.ListFormat` |
| `scientificId` | `id` ← `params.external_id` |
| `autoCategory`, `autoCategoryNoMatch`, `sortOrderAppended`, `digitsId`, `decimalComma`, `categoryPublishes` | passed through by name |
| every other code | no parameters |

- **Unknown codes:** a code missing from the table at runtime, such as one a server sends, is worded `issues.unknown`.
- **`commitRefusalKey`:** an exhaustive switch over `stale`, `refusedAnswers`, `refusedInvalid`, `forbidden` and `failed`, mapping to `commit.stale`, `commit.refusedAnswers`, `commit.refusedInvalid`, `commit.refusedForbidden` and `commit.failed`.
- **`changeLabel`:** returns one of:
  - `changes.fieldLocale` for a localized value;
  - `changes.choiceLabel` or `changes.choiceValue` for a choice;
  - `editor.choices.legend` for the choice order;
  - `changes.path` for a key path;
  - otherwise the 245/246 field label or `changes.fields.*`.

## Red and green unit runs
| Step | Command | Red | Green |
|------|---------|-----|-------|
| Task 1 | `vitest run …/readImportFile.test.ts …/writeExportFile.test.ts` | `Failed to resolve import "./readImportFile"` / `"./writeExportFile"`, `Test Files 2 failed (2)  Tests no tests` | `Tests 23 passed (23)` |
| Task 2 | `vitest run …/importMessages.test.ts` | `Failed to resolve import "./importMessages"`, `Tests no tests` | `Tests 166 passed (166)`; `src/lib/admin/questions` 33 files, `641 passed` |
| Coverage probe | `probeNotice` added to `IMPORT_NOTICE_CODES` and `probe_issue` to `IMPORT_PLAN_ISSUE_CODES`, both locally and then reverted, with the diff for `importPlan.type.ts` empty afterwards | `Tests 4 failed \| 166 passed (170)`: two catalogue-key tests and two own-key tests | back to 166 passed |

`INTERCHANGE_ERROR_CODES` is covered by the same `it.each` over the built package's list. The probe used the frontend list, because a probe in app-shared would need a package rebuild.

## Gates (exit codes)
| Gate | Exit |
|------|------|
| `yarn workspace @openvaa/frontend check` (2874 files, 0 errors, 0 warnings) | 0 |
| `yarn assert:comment-hygiene` | 0 |
| `yarn assert:unit-coverage` (0 violations) | 0 |
| eslint and prettier on the touched files | 0 |
| `command grep -c "MAX_IMPORT_BYTES = 5 \* 1024 \* 1024" readImportFile.ts` | prints 1 |
| staged-path guard on each commit | prints nothing |

## E2E
- None in this plan. `command grep -rln "admin/questions/import" apps/frontend/src/routes` prints only `apps/frontend/src/routes/admin/(protected)/questions/importActions.server.ts`. That file imports the planner, not these modules.
- `readinessMessages.ts` only gains an `export` on an unchanged function.
- First E2E coverage comes in 247-12.

## Deviations from Plan

### Auto-fixed Issues

**1. [Reuse] `inSentence` exported from `readinessMessages.ts`**
- **Found during:** Task 2.
- The in-sentence kind and status words follow the readiness rule: lower-case the first letter except in `de` and `lb`.
- The rule is reused rather than copied. The function body is unchanged, and it gains a TSDoc.
- This file is outside the plan's file list.
- **Commit:** `aa066bcc3`.

**2. [Plan text] `ImportMessageContext` gains `questionName?` and `kind?`**
- `questionName` feeds `readinessReasonList` for the `questionsNotReady` reason, and defaults to the id.
- `kind` names the `name` field in `changeLabel` and in notices, whose path cannot tell the kind. It defaults to question.

**3. [Rule 2 - Correctness] JSON row cap and the BOM**
- The plan names only the CSV row cap. A JSON file of more than 5,000 items is refused with the same key before the parse.
- A JSON file starting with a BOM is read, because spreadsheet-adjacent editors write one.

**4. [Orchestrator] STATE.md and ROADMAP.md**
- Updated through `gsd-sdk query … --ws admin-content`, as the orchestrator directs, instead of the plan's "never edit".
- IO-02, IO-03 and IO-06 stay unmarked because they span the phase.

## Notes for 247-11
- Show a `fileIssues` result as the file field's error: `issueMessage` for each issue.
- Show `refused` as `t(key, params)`.
- On `parsed`, `fileLine(read, ctx)` gives the file line, and `read.result.patch` is what `checkImport` posts.
- Pass `ctx.kind` per plan row to `changeLabel` and `noticeMessage`.
- `commit.stale` needs the reply's `count`.

## Known Stubs
None.

## Threat Flags
None beyond the plan's register:
- **T-247-39:** the size cap is checked before reading and the row cap before parsing, with tests.
- **T-247-40:** keys are built from typed codes only. A test with a hostile code and hostile values asserts every key matches `^adminApp\.[A-Za-z_.]+$`.
- **T-247-41:** a test checks that a stored `=x` is written `'=x`.
- **T-247-42:** `commitRefusalKey` is an exhaustive switch, and an unknown type is a compile error (`@ts-expect-error`) and throws.

## Self-Check: PASSED
- All six created files exist, and `readinessMessages.ts` is modified.
- Commits `a998f25b2` and `aa066bcc3` are in `git log` and pushed to `origin/feat/admin-content-editing`.
