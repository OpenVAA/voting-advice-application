---
phase: 247-question-import-and-export
plan: 02
subsystem: interchange-codec
tags: [csv, formula-injection, clear-token, decimal-comma, tsv, patch-mode, app-shared, dev-seed]
requires:
  - phase: 247-01
    provides: "phase scripts bound to 246-full; adminApp.import catalogue already carrying the five new issue keys"
provides:
  - "questionInterchangeClear.ts: QUESTION_INTERCHANGE_CLEAR_TOKEN, ClearToken, isClearToken, isNearClearToken, neutraliseCell, restoreCell"
  - "INTERCHANGE_ERROR_CODES + conflicting_value, unknown_choice_id, clear_required, clear_not_allowed, near_clear_token (44 codes)"
  - "readCsv detects a tab delimiter; writeCsv quotes a field holding a tab"
  - "QuestionTableOptions.mode ('document' | 'patch') and .delimiter; QuestionTableNotice; QuestionTableParseResult (success carries notices)"
  - "fixtures nordicExcel.csv and spreadsheetPitfalls.csv for 247-04 and 247-06"
affects: [247-03, 247-04, 247-06, 247-09]
tech-stack:
  added: []
  patterns:
    - "Bijective apostrophe escape in the table codec, so CSV, XLSX and dev-seed share it"
    - "Clear token checked on the raw (unescaped) cell, before restore and before JSON.parse"
key-files:
  created:
    - packages/app-shared/src/data/interchange/questionInterchangeClear.ts
    - packages/app-shared/src/data/interchange/questionInterchangeClear.test.ts
    - packages/app-shared/src/data/interchange/fixtures/nordicExcel.csv
    - packages/app-shared/src/data/interchange/fixtures/spreadsheetPitfalls.csv
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-02-e2e.md
  modified:
    - packages/app-shared/src/data/interchange/questionInterchangeErrors.ts
    - packages/app-shared/src/data/interchange/questionInterchangeTable.ts
    - packages/app-shared/src/data/interchange/questionInterchangeTable.test.ts
    - packages/app-shared/src/data/interchange/index.ts
    - packages/app-shared/src/utils/csv.ts
    - packages/app-shared/src/utils/csv.test.ts
    - packages/dev-seed/tests/cli/resolve-template.test.ts
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-applied-versions.txt
key-decisions:
  - "near_clear_token is raised in patch mode only: document mode must keep the round trip total, and a stored text such as '#clear' is not escaped by the planned rule"
  - "The decimal comma depends on the delimiter option alone, not on the mode; dev-seed passes no delimiter, so its reading is unchanged"
  - "In patch mode the token is read in every item column, JSON columns included; which columns may be cleared is left to the patch parse (247-04). Until then, unflatten's document schema refuses a token in color/scope columns with invalid_type"
  - "An unserved locale is one in staticSettings.supportedLocales but not in options.locales; any other code stays invalid_locale in both modes"
requirements-completed: []
duration: 33min
completed: 2026-12-15
---

# Phase 247 Plan 02: Clear token, formula escape, decimal comma and tab files Summary

**The shared table codec now writes formula-safe cells with a bijective apostrophe escape, reads the `#CLEAR` token in a new patch mode (and refuses it in document mode), accepts a decimal comma in `;` files with a notice, drops unserved-locale columns with a notice, and `readCsv` reads tab-separated files. Dev-seed's loading is unchanged.**

## Performance

- Started 2026-12-15T14:38Z, completed about 15:11Z (about 33 min, including the 20-minute targeted E2E run)
- 2 tasks, 3 commits (2 code, 1 evidence); 15 files created or modified

## Task Commits

1. **Task 1: clear token, cell escape, new codes, tab-separated CSV** `a9f0c0a06`
2. **Task 2: table form escape, token, decimal comma, unserved locales** `1a1b917a3`
3. **Task 2 step 9: targeted E2E evidence** `222e69780`

## What was done

### Exports added (`questionInterchangeClear.ts`, re-exported from `interchange/index.ts`)
- `QUESTION_INTERCHANGE_CLEAR_TOKEN = '#CLEAR' as const` and `type ClearToken`.
- `isClearToken(value: unknown)` matches the token exactly.
- `isNearClearToken(value: string)` is true when the trimmed, upper-cased value equals the token but the value itself is not the token.
- `neutraliseCell(text)` and `restoreCell(text)`.
- The table module also exports two new types, `QuestionTableNotice` and `QuestionTableParseResult`. `QuestionTableOptions` gains `mode` and `delimiter`, each with TSDoc.

### Codes added
`conflicting_value`, `unknown_choice_id`, `clear_required`, `clear_not_allowed` and `near_clear_token`. They are listed as an "import" group in the doc comment, bringing the total to 44. Plan 247-01 had already put all five into the `adminApp.import.issues.*` catalogue.

### The escape rule
- **On write:** a text matching `/^'*(?:[=+\-@\t\r]|#CLEAR$)/` gets one leading `'`.
- **On read:** a text matching `/^'+(?:[=+\-@\t\r]|#CLEAR$)/` loses one leading `'`.
- **Where it applies:** text-codec columns (`external_id`, `category`, `type`, `category_type`, `subtype`) and every localized cell. Number, boolean and JSON cells are not escaped.
- **The token:** it is checked on the raw cell before the restore. An exported `'#CLEAR` therefore reads back as the text `#CLEAR` in both modes, and only an unescaped `#CLEAR` counts as a clear.

### Table reading
- **`mode: 'patch'`**
  - A `#CLEAR` cell stores the token as the key's value: a localized locale, or any item column with the token checked before `JSON.parse`.
  - A near miss gives `near_clear_token` with `params: { token }`, a row and a column.
  - A localized column whose locale is supported but not served is dropped, and one file-level `unservedLocales` notice lists those locales in header order.
- **`mode: 'document'`** (the default, and what dev-seed uses): a `#CLEAR` cell gives `clear_not_allowed`. Unserved locales still give `invalid_locale`.
- **Decimal comma:** when `delimiter === ';'`, a number cell matching `/^-?\d+,\d+$/` is read with `.` and gives a `decimalComma` notice `{ row, column, params: { value, number } }`.
- **Result shape:** `unflattenQuestionTable` returns `notices` on success, empty unless a notice applies. The existing fields are unchanged, so `templateFromParse` in dev-seed still type-checks without edits.

### Fixtures
- **`nordicExcel.csv`:** a BOM (`ef bb bf`), `;` delimiters and CRLF. It holds:
  - the category `nordic-cat`;
  - the `singleChoiceOrdinal` question `nordic-q-likert`, with `sort_order` `2,5` and a two-choice `choices` JSON cell (the JSON keeps `.`);
  - the text question `nordic-q-text`, with a quoted multiline `info.fi` `"Ensimmäinen rivi;\nToinen rivi."`.
- **`spreadsheetPitfalls.csv`:** a comma file with CRLF and no BOM. It holds the category `007`, the question `1.23E+15` in category `007`, an unescaped `name.en` `=1+1`, and `info.en` `#clear` (the near miss).

### Red and green unit runs
| Step | Command | Red (before implementation) | Green |
|------|---------|-----------------------------|-------|
| Task 1 | `vitest run src/data/interchange/questionInterchangeClear.test.ts src/utils/csv.test.ts` | `Test Files 2 failed (2)  Tests 2 failed / 12 passed (14)` (clear module missing; tab not detected; tab not quoted) | `Tests 51 passed (51)` |
| Task 2 | `vitest run src/data/interchange/questionInterchangeTable.test.ts` | `Tests 11 failed / 58 passed (69)` | `src/data/interchange`: `Tests 194 passed (194)` |
| Task 2 dev-seed | `vitest run tests/cli/resolve-template.test.ts` | `Tests 1 failed / 27 passed (28)`, `expected { en: '\'=x' } to deeply equal { en: '=x' }` | `Tests 28 passed (28)` after the `app-shared` build |

### Gates (exit codes)
| Gate | Exit |
|------|------|
| `app-shared` full `vitest run` (31 files, 629 tests) | 0 |
| `dev-seed` full `vitest run` (84 files, 1362 tests, with the stack up) | 0 |
| `yarn workspace @openvaa/app-shared build` | 0 |
| `yarn workspace @openvaa/app-shared lint` | 0 |
| `yarn workspace @openvaa/dev-seed typecheck` | 0 |
| `yarn workspace @openvaa/frontend check` (4503 files, 0 errors, 0 warnings) | 0 |
| `yarn assert:comment-hygiene` | 0 |
| prettier on `packages/app-shared/src` and the dev-seed test | 0 |

## E2E evidence
- **Run:** `tests/e2e-runs/247-02-admin-questions`, at HEAD `1a1b917a3`, through `e2e-hold.sh`. The applied gate was OK.
- **Result:** wrapper exit 0 and not void. `admin-questions` passed 66 of 66 against a `246-full` baseline of 66, so the delta is 0 and no titles changed. `project-pins.mjs` exited 0. The record is in `evidence/247-02-e2e.md`.
- **Voter grep:** after `yarn workspace @openvaa/frontend build` (exit 0), `voter-grep.mjs` finds `questionInterchangeClear`, `QUESTION_INTERCHANGE_CLEAR_TOKEN` and `#CLEAR` in no voter chunk and no admin-only chunk. No `voter-journey` run was needed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `near_clear_token` is raised in patch mode only**
- **Found during:** Task 2
- **Issue:** The planned escape does not cover near misses. Raising `near_clear_token` in document mode too would turn a stored text such as `#clear` into an error on dev-seed's or a backup's round trip, which would break the "dev-seed unchanged" truth.
- **Fix:** Document mode treats near misses as text and refuses only the exact token. In patch mode a stored `#clear` exported and re-imported is a visible `near_clear_token` error, never a silent clear.
- **Commit:** `1a1b917a3`

**2. [Rule 1 - Bug] The JSON-column token test asserts what the interim reader yields**
- **Found during:** Task 2
- **Issue:** In patch mode, a `#CLEAR` in `color` reaches the whole-document schema, which wants an object and refuses the value with `invalid_type`. The token never becomes an `invalid_json_cell`. The patch schema that accepts it is 247-04's.
- **Fix:** The test asserts that exact single `invalid_type` issue at `color`, which proves the token was read before `JSON.parse`.
- **Commit:** `1a1b917a3`

**3. [Recorded] `git stash list` was run once**
- A read-only `git stash list` slipped into a command while I was checking package resolution. It changed nothing; no stash was pushed, popped or applied.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- **T-247-05:** mitigated by the escape on every text and localized cell, tested over the trigger set and the 14-string bijection.
- **T-247-06:** mitigated by `near_clear_token` in patch mode, and because an escaped `'#CLEAR` is always text.
- **T-247-07:** mitigated because document mode refuses the token with `clear_not_allowed`.

## Self-Check: PASSED

- All created files exist: `questionInterchangeClear.ts`, its test, both fixtures and `247-02-e2e.md`.
- Commits `a9f0c0a06`, `1a1b917a3` and `222e69780` are in `git log` and on `origin/feat/admin-content-editing`.
