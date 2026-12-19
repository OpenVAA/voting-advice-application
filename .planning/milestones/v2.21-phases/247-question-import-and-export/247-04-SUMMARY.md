---
phase: 247-question-import-and-export
plan: 04
subsystem: interchange-codec
tags: [import, patch, clear-token, zod, csv, json, app-shared]
requires:
  - phase: 247-03
    provides: "readQuestionTableRows (patch mode, row reads with columns, paths and empty cells)"
provides:
  - "questionImportPatch.schema.ts: ClearTokenSchema, PatchLocalizedSchema, CategoryPatchSchema, QuestionPatchSchema, ImportSourceSchema, PathValueSchema, QuestionImportNoticeSchema, QuestionImportPatchSchema, QUESTION_IMPORT_MAX_ITEMS, QUESTION_IMPORT_NOTICE_CODES; types CategoryPatch, QuestionPatch, ImportSource, ImportPathValue, QuestionImportNotice, QuestionImportPatch"
  - "parseQuestionImport.ts: parseQuestionImportJson, parseQuestionImportTable; types QuestionImportParseResult, ParseQuestionImportOptions"
  - "QuestionObjectSchema exported; localizedValues, localeIssues, crossItemIssues exported (types InterchangeCheckedItem, InterchangeCheckedCollections)"
  - "readQuestionTableRows option rowIssues: 'refuse' | 'report'; success result carries issues"
affects: [247-06, 247-08, 247-09, 247-11]
tech-stack:
  added: []
  patterns:
    - "Refusing the token before the value check: z.unknown().superRefine(token).pipe(schema), so the token answers clear_required / clear_not_allowed instead of invalid_type"
    - "Builder functions called once with a pure annotation wherever a schema reads another schema's .shape"
    - "An own __proto__ key is refused on the raw input, before zod builds an object (zod drops it silently otherwise)"
key-files:
  created:
    - packages/app-shared/src/data/interchange/questionImportPatch.schema.ts
    - packages/app-shared/src/data/interchange/questionImportPatch.schema.test.ts
    - packages/app-shared/src/data/interchange/parseQuestionImport.ts
    - packages/app-shared/src/data/interchange/parseQuestionImport.test.ts
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-04-e2e.md
  modified:
    - packages/app-shared/src/data/interchange/questionInterchange.schema.ts
    - packages/app-shared/src/data/interchange/parseQuestionInterchange.ts
    - packages/app-shared/src/data/interchange/questionInterchangeTable.ts
    - packages/app-shared/src/data/interchange/questionInterchangeTable.test.ts
    - packages/app-shared/src/data/interchange/index.ts
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-applied-versions.txt
key-decisions:
  - "An item or row with any issue is left out of the patch; its issues come back beside the accepted items. Duplicate external ids refuse the second and later occurrences"
  - "readQuestionTableRows gains rowIssues: 'report' (default 'refuse', unchanged contract): only header issues, missing_version and mixed_versions then refuse the table"
  - "duplicate_external_id keeps params.external_id (the plan's behaviour line said params.id; step 1 forbids renaming params at the source, and importMessages maps them)"
  - "source.position is the 0-based index among the file's items of its kind, counting refused items, so a JSON issue path and a patch item agree"
  - "In JSON, an empty-string locale is listed in source.empty as <field>.<locale> or choices.<id>.label.<locale>, and a localized value or label left with no locale is dropped (unchanged)"
  - "A table read's version is checked against the supported versions in the import parse (unsupported_version, column format_version), since readQuestionTableRows does not check it"
requirements-completed: []
duration: 25min
completed: 2026-12-15
---

# Phase 247 Plan 04: Patch parse of import files Summary

**The import now reads a file as a patch. Every key is optional except `external_id`. The clear token `#CLEAR` is accepted only where D-05 allows it, and refused elsewhere with `clear_required` or `clear_not_allowed`. A JSON file and a table file produce the same serialisable `QuestionImportPatch`, which carries per-item sources, dotted values and notices. The server can re-validate that patch with `QuestionImportPatchSchema`, the same schema the browser's output already satisfies.**

## Performance
- Started at 15:27Z and finished at 15:52Z, about 25 minutes including the 9-minute targeted E2E run.
- 2 tasks and 3 commits (2 code, 1 evidence); 11 files created or modified.

## Task Commits
1. **Task 1: patch schemas and the posted-patch schema** `7c88d5b6e`
2. **Task 2: `parseQuestionImportJson` and `parseQuestionImportTable`** `3d3f97715`
3. **Task 2 step 4: targeted E2E evidence** `661a0962d`

## Exports
- **`questionImportPatch.schema.ts`:**
  - `ClearTokenSchema` and `PatchLocalizedSchema`.
  - `CategoryPatchSchema` and `QuestionPatchSchema`, built with `.partial().extend(...)` from `InterchangeCategorySchema` and `QuestionObjectSchema`.
  - `ImportSourceSchema`, `PathValueSchema` and `QuestionImportNoticeSchema`.
  - `QuestionImportPatchSchema`, plus the constants `QUESTION_IMPORT_MAX_ITEMS` (5000) and `QUESTION_IMPORT_NOTICE_CODES`.
  - The inferred types `CategoryPatch`, `QuestionPatch`, `ImportSource`, `ImportPathValue`, `QuestionImportNotice` and `QuestionImportPatch`.
- **`parseQuestionImport.ts`:** `parseQuestionImportJson(input, { locales })` and `parseQuestionImportTable(rows, { locales, delimiter })`. Both return `QuestionImportParseResult`:
  - on success, `{ success: true; patch; issues }`;
  - on refusal, `{ success: false; issues }`.
- **`parseQuestionInterchange.ts`:** `localizedValues`, `localeIssues` and `crossItemIssues` are now exported. They take `InterchangeCheckedCollections`, a sparse list in which a hole keeps the index of the items after it. The document parse behaves as before, and `parseQuestionInterchange.test.ts` is unchanged and green.
- **`questionInterchange.schema.ts`:** `QuestionObjectSchema` is exported.
- **`questionInterchangeTable.ts`:** `QuestionTableRowsOptions.rowIssues` is new. The success result of `readQuestionTableRows` now carries `issues`, which is empty under the default `refuse`.

## Clear scope as implemented
| Key | Token | Code when refused |
|-----|-------|-------------------|
| `short_name`, `info` (whole value or one locale) | accepted | — |
| `name`, one locale | accepted | — |
| `name`, whole value | refused | `clear_required` |
| `color`, `subtype`, `elections`, `constituencies`, `election_rounds`, `entity_type` | accepted | — |
| `allow_open`, `required` (questions) | accepted | — |
| `external_id`, `type`, `category`, `category_type`, `draft`, `sort_order` | refused | `clear_required` |
| `custom_data`, `settings`: the whole value or any string at any depth | refused | `clear_not_allowed`, at the token's path |
| `choices`: the whole list, a choice `id`, a `normalizableValue`, or a whole plain-string `label` | refused | `clear_not_allowed` |
| `choices[i].label.<locale>` | accepted | — |
| A dotted value (`PathValueSchema`) outside `choices.<id>.label.<locale>` | refused | `clear_not_allowed` |

- **Choice labels:** a choice in a patch may leave out `label`. The choice then gives only its structure, and the stored label is kept.
- **Codes the document schema answers:** the patch schemas keep them. These are `forbidden_key`, `unknown_key`, `uuid_reference`, `empty_external_id`, `null_value`, `invalid_type` and `invalid_value`.
- **Unsafe keys:** an own `__proto__` key anywhere in an item or a posted patch answers `invalid_value`, before any object is built (T-247-16). Unsafe dotted path keys answer `invalid_value` too.
- **Posted patch, in `QuestionImportPatchSchema`:**
  - More than 5000 items in total answer `out_of_range` with `params.maximum`, before any item is read (T-247-15).
  - A category item with a `choices` or `settings` dotted value answers `cell_not_allowed_for_kind`.
  - Each dotted value is checked for consistency: for a choice, the choice id, key and locale must match its path, and the value must have the right type. A dotted value that fails this answers `invalid_value`.

## D-06 empty-cell reading
- **Table:** `source.empty` is the row read's `empty` list exactly as `readQuestionTableRows` gives it. It is not recomputed here.
- **JSON:** an empty-string locale value is moved out of the item into `source.empty`:
  - for a localized field, as `<field>.<locale>`;
  - for a choice label, as `choices.<String(id)>.label.<locale>`.
  - A localized value, or a label, that is left with no locale is dropped and reads as unchanged.
- **Planner (247-06):** it turns these empty cells into `emptyOverStored` where the stored value is non-empty. An absent column is not listed.

## Document vs row issues
- **What refuses the whole file:**
  - **JSON:** `not_an_object`, `unsupported_format`, `missing_version` and `unsupported_version`, each as the only issue. After those come a top-level key other than the four format keys (`forbidden_key` or `unknown_key`) and a collection that is present but not a list (`invalid_type`). A missing collection counts as empty.
  - **Table:** the header issues (`missing_column`, `duplicate_column`, `unknown_column`, `invalid_locale`, unsafe dotted key), `missing_version`, `mixed_versions` and `unsupported_version`.
- **Row and item issues:** these come back in `issues`, and the item is left out of the patch.
  - Table issues carry `row` and `column`. JSON issues carry the path `[collection, index, …]`.
  - Table issues come first in the order the reader gives them, then the schema and path issues row by row, then the cross-item issues.
- **Notices:**
  - The table's `decimalComma` and `unservedLocales` notices are carried over.
  - In JSON, one file-level `unservedLocales` notice is answered when values of a supported but unserved locale are dropped. An unknown locale code answers `invalid_locale`.
  - `scientificId` (`/^\d(\.\d+)?E\+\d+$/i`) is noted for every row or item, including refused ones, with `params.external_id`. In a table it also carries `row` and `column`.

## Red and green unit runs
| Step | Command | Red | Green |
|------|---------|-----|-------|
| Task 1 | `vitest run questionImportPatch.schema.test.ts questionInterchange.schema.test.ts` | `Test Files 1 failed (1)  Tests no tests` (`Failed to resolve import "./questionImportPatch.schema"`) | `Tests 112 passed (112)`; `src/data/interchange` 328 passed |
| Task 2 | `vitest run src/data/interchange/parseQuestionImport.test.ts` | `Test Files 1 failed (1)  Tests no tests` (module `./parseQuestionImport` missing) | `Tests 33 passed (33)`; `src/data/interchange` 362 passed (9 files) |

## Gates (exit codes)
| Gate | Exit |
|------|------|
| `app-shared` full `vitest run` (34 files, 797 tests) | 0 |
| `app-shared` `tsc --noEmit` and eslint on `src/data/interchange` | 0 |
| `yarn workspace @openvaa/app-shared build` | 0 |
| `dev-seed` `vitest run tests/cli/resolve-template.test.ts` (30 tests) and `yarn workspace @openvaa/dev-seed typecheck` | 0 |
| `yarn workspace @openvaa/frontend check` (4506 files, 0 errors, 0 warnings) | 0 |
| `yarn assert:comment-hygiene` | 0 |
| `command grep -c "^export const .* = z\." questionImportPatch.schema.ts` | prints 0 |
| `command grep -c "export const QuestionObjectSchema" questionInterchange.schema.ts` | prints 1 |

## E2E evidence
- **Run:** `tests/e2e-runs/247-04-admin-questions`, at HEAD `3d3f97715`, through `e2e-hold.sh`. The applied gate was OK.
- **Result:** wrapper exit 0 and not void. `admin-questions` passed 66 of 66 against a `246-full` baseline of 66, so the delta is 0 and no titles changed. `project-pins.mjs` exited 0.
- **Voter grep:** the module's own literals appear in no chunk of the build. These are the notice-code enum, the envelope key list, the scientific-id pattern and the dotted-key enum. The bare word `scientificId` does appear in a voter chunk, but only as a Paraglide message key of the admin import catalogue; that is noted in the evidence.
- **Record:** `evidence/247-04-e2e.md`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `readQuestionTableRows` could not answer row issues beside rows**
- **Found during:** Task 2.
- **Issue:** 247-03's reader refuses the whole table on any issue, but the plan needs row issues such as `invalid_number` beside the accepted rows, with `success` staying true.
- **Fix:** a new option, `rowIssues: 'report'`. Its default, `refuse`, keeps the existing contract and tests. A new table test covers both modes.
- **Files modified:** `questionInterchangeTable.ts`, `questionInterchangeTable.test.ts` (neither is in the plan's file list).
- **Commit:** `3d3f97715`

**2. [Rule 1 - Correctness] Table version check**
- `readQuestionTableRows` does not check the version against the supported list; `unflattenQuestionTable` relies on the document parse for that. The import table parse now answers `unsupported_version` itself.

**3. [Rule 2 - Security] The `__proto__` refusal runs on the raw input**
- **Issue:** zod 4 drops an own `__proto__` key from a record silently, so a check on the parsed value never sees it.
- **Fix:** the item schemas and the posted-patch schema scan their input first and answer `invalid_value` (T-247-16).

**4. [Rule 2 - Security] `PathValueSchema` checks more than the plan listed**
- Beyond mirroring `QuestionTablePathValue`, it refuses unsafe path keys, a token outside a choice label, inconsistent choice parts and category items with `choices` or `settings` paths. A posted patch therefore cannot smuggle a value past the browser-side reader.

**5. [Plan text] `duplicate_external_id` keeps `params.external_id`**
- The behaviour bullet said `params.id`. Action step 1 says params are not renamed at the source (RESEARCH Pitfall 12), so the existing `external_id` parameter stays for `importMessages` (247-09) to map.

**6. [Bundle rule] `.shape` reads happen inside builder functions**
- A pure annotation cannot stand on a bare member read. Each patch schema that reads `QuestionObjectSchema.shape` is therefore built by a function called once with `/* @__PURE__ */`.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- **T-247-13:** mitigated by the strict patch schemas with `forbidden_key` and `uuid_reference`.
- **T-247-14:** mitigated by the clear scope in the table above.
- **T-247-15:** mitigated by the 5000-item cap, checked before items are read.
- **T-247-16:** mitigated by the `__proto__` refusal before any object is built, with tests in both test files.

## Self-Check: PASSED

- All created files exist: `questionImportPatch.schema.ts`, `parseQuestionImport.ts`, their tests and `247-04-e2e.md`.
- Commits `7c88d5b6e`, `3d3f97715` and `661a0962d` are in `git log` and on `origin/feat/admin-content-editing`.
