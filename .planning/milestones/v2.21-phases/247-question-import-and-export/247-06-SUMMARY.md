---
phase: 247-question-import-and-export
plan: 06
subsystem: admin-questions-import
tags: [import, planner, readiness, semantic-diff, order-keys, staleness, frontend]
requires:
  - phase: 247-05
    provides: "mergeCategory/mergeQuestion (MergedQuestion), fieldChanges/isUnchanged, questionSafetyIssues, closestExternalId"
  - phase: 247-04
    provides: "QuestionImportPatch, ImportSource, ImportPathValue, parseQuestionImportJson/Table"
provides:
  - "importPlan.type.ts: ImportStoredSnapshot, PlanQuestionImportInput, ImportAnswerCounts, ImportRefusal, IMPORT_PLAN_ISSUE_CODES, ImportPlanIssueCode, ImportIssue, IMPORT_NOTICE_CODES, ImportNoticeCode, ImportNotice, ImportPlanRow(Kind), ImportOutcome, ImportEvidence, ImportCommit(Category|Question)Item, ImportCommit, ImportPlan, ImportEditorRow"
  - "planQuestionImport.ts: planQuestionImport"
  - "planPolicy.ts: locateIssue, serverVerdicts, autoCategories, applyStatus, assignOrderKeys, rowNotices, semanticAcknowledgement; types PlanningRow, PlanCollection, ItemIssue"
  - "toEditorRow.ts: toEditorRow, categoryTypeOf, NEW_CATEGORY_PREFIX, ImportCategoryType"
  - "fixtures/storedSnapshot.ts: allQuestionTypesDocument, storedSnapshot, uuid, version (test data)"
affects: [247-07, 247-08, 247-09, 247-11, 247-12]
tech-stack:
  added: []
  patterns:
    - "One planner for the browser preview and the server's check and commit: codes and data, never text"
    - "Policy steps write into the planner's working rows in a fixed order; outcomes and changes are computed after them"
    - "The import reuses the editor's semanticDiff and readiness rules through an editor-row adapter, never a second copy"
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/import/importPlan.type.ts
    - apps/frontend/src/lib/admin/questions/import/planQuestionImport.ts
    - apps/frontend/src/lib/admin/questions/import/planQuestionImport.test.ts
    - apps/frontend/src/lib/admin/questions/import/planPolicy.ts
    - apps/frontend/src/lib/admin/questions/import/planPolicy.test.ts
    - apps/frontend/src/lib/admin/questions/import/toEditorRow.ts
    - apps/frontend/src/lib/admin/questions/import/toEditorRow.test.ts
    - apps/frontend/src/lib/admin/questions/import/fixtures/storedSnapshot.ts
  modified:
    - apps/frontend/src/lib/admin/questions/questionForm.ts
key-decisions:
  - "[Phase 247] Commit items are typed ImportCommit(Category|Question)Item: a create is a whole bulk_import item, an update carries external_id plus only the changed keys, a cleared key as null (BulkImportQuestionItem itself cannot express either)"
  - "[Phase 247] A question the counts record lacks is uncounted (null), so a semantic change to it asks first; 247-08 must pass a count for every stored question"
  - "[Phase 247] An auto-created category is { external_id, draft: true, sort_order } only, named by its external id in the list until edited; its category type is the database default (opinion), which the semantic diff assumes"
  - "[Phase 247] emptyOverStored is noted only for values the clear token can remove (short_name, info, color, subtype, scope lists, allow_open, required, a locale of name/short_name/info, a choice-label locale), and not for a JSON cell whose dotted columns carry the value"
  - "[Phase 247] Duplicate (kind, external id) items in a patch make every one of them an error, so a posted patch the browser parse would have refused cannot slip through on the server"
  - "[Phase 247] A missing required key that zod reports as invalid_value (an enum such as type) is answered as invalid_type"
requirements-completed: []
duration: 15min
completed: 2026-12-15
---

# Phase 247 Plan 06: The import planner Summary

**`planQuestionImport` is one pure function for the browser's preview and the server's check and commit. It reads a patch, a snapshot of the stored rows, answer counts and the server's verdicts. For each row it decides one outcome (error, create, update or unchanged) and works out the field changes, located issues, notices and any acknowledgement needed. It also builds the commit: changed values only, with `{ kind, external_id, updated_at | null }` evidence for every touched row. Exporting and then importing the file unchanged plans to nothing: this holds for JSON and for CSV under Default, All and None, across every question type.**

## Performance
- Started at 16:14Z and finished at 16:29Z, about 15 minutes.
- 3 tasks, 3 commits, 9 files.

## Task Commits
1. **Task 1: contract types and the planner core, with the no-op property test** `15cb63736`
2. **Task 2: the editor-row adapter `toEditorRow`** `089d4256e`
3. **Task 3: policy (status, order, auto categories, notices, acknowledgement, server verdicts)** `d8d421d39`

## Contract (importPlan.type.ts)
- **Input:**
  - `ImportStoredSnapshot` holds categories `{ item, id, updated_at, draft }`, questions `{ item, row, updated_at }` and `scope` (external id → uuid). Every `updated_at` is kept as the PostgREST string.
  - `PlanQuestionImportInput` holds `patch`, `stored`, `counts`, `answersFit?`, `refusals?` (keyed `question:<id>` / `category:<id>`), `locales` and `defaultLocale`.
- **Output:**
  - `ImportPlan` holds `rows`, `fileNotices`, `absentCount`, `summary`, `acknowledgeSet` and `commit`.
  - The `summary` fields are `create`, `update`, `acknowledge`, `unchanged`, `errors`, `draftCategories` and `notices`.
  - Each `ImportPlanRow` holds `kind`, `externalId`, `source?`, `outcome`, `changes`, `issues`, `notices`, `acknowledge?`, `names` and `categoryExternalId?`.
  - `ImportCommit` holds `items` (categories first), `versions` and `acknowledged`.
- **Issue codes added (`IMPORT_PLAN_ISSUE_CODES`):** `not_ready`, `refused_answers`, `refused_invalid`, `refused_category`, `range_empty`, `scale_flat`, `min_above_max`, `ranking_ids_not_text`. `choiceValueMissing` maps to `missing_normalizable_value`.
- **Notice codes (`IMPORT_NOTICE_CODES`):** `emptyOverStored`, `draftIgnored`, `newDraftDefault`, `newPublished`, `categoryPublishes`, `autoCategory`, `autoCategoryNoMatch`, `unservedLocales`, `sortOrderAppended`, `sortOrderAppendedCategory`, `digitsId`, `decimalComma`, `scientificId`, `clearOnEmptyStored`. `ImportNotice` is `{ code, params, column? }`; `column` is set in table files.

### Notice params
| Code | params |
|------|--------|
| `emptyOverStored` | `{ field, locale?, token: '#CLEAR' }`; `field` is a key, a localized field, or `choices.<id>.label` |
| `draftIgnored` | `{ kind: 'category' \| 'question', status: 'draft' \| 'published' }` |
| `newDraftDefault`, `sortOrderAppendedCategory` | `{}` |
| `newPublished` | `{ whenClause: 'now' }` or `{ whenClause: 'category', category }` |
| `categoryPublishes` | `{ count }`: the non-draft questions in the category after the import |
| `autoCategory` / `autoCategoryNoMatch` | `{ category, closest }` / `{ category }` |
| `sortOrderAppended` | `{ category }` |
| `digitsId` | `{ id, stored }` |
| `clearOnEmptyStored` | `{ field }` |
| `decimalComma`, `scientificId`, `unservedLocales` | as the parse gives them. Each is attached to its row by `row`, or for JSON `scientificId` by `params.external_id`. Anything unattached is a file notice |

### Issue location
- **Value from the file:** the issue carries `[collection, position, …path]`, plus `row` and `column` in a table. The column is found from the localized column first, then the dotted column, then the key column.
- **Value from the stored row:**
  - If the file changed `type`, the issue points at the `type` column. Example: a text question changed to Likert without choices gives `choices_required` at `type`.
  - Otherwise it carries `[collection, position]` and `row` alone.

## Order of policy steps
1. Merge and validate each file item:
   - merge with the stored item;
   - apply a given `sort_order`;
   - check for a duplicate external id;
   - validate with the document schema;
   - run the voter-safety rule on a changed or created question;
   - check scope references (`unresolved_reference`, `params.id`).
2. Server verdicts: `refused_answers`, `refused_invalid` and `refused_category { category }`.
3. Auto categories: rows are prepended to `rows`; error questions are skipped.
4. Status:
   - an update keeps its stored status, with `draftIgnored`;
   - a create follows the readiness gate (`not_ready { reasons }`, never a downgrade);
   - on a published row, a clear that leaves it not ready is `clear_required`;
   - `newPublished` is decided after the categories' status.
5. Order keys: `keyBetween` over the post-import keys, file categories before auto categories, questions per category in file order. When no key fits, the row is `invalid_number` at `sort_order`.
6. Cell notices: `emptyOverStored` and `digitsId`.
7. Field changes and outcomes.
8. Semantic acknowledgement on update rows: `semanticDiff` on `rowToFormModel(toEditorRow(...))`, then `needsConfirmation`.
9. Summary.
10. Commit, written only when there is no error row and at least one create or update.

## Auto-category shape
- **Commit item:** `{ external_id, draft: true, sort_order: <last category key + 1> }`.
  - The format makes `name` optional, so an auto category is listed by its external id until someone edits it.
  - Its evidence is `{ kind: 'category', external_id, updated_at: null }`.
  - It comes first in `question_categories`.
- **Category type:** the database default, `opinion`. `categoryTypeOf` answers `null` for it, and the semantic diff reads that `null` as `opinion`.

## Red and green unit runs
| Step | Command | Red | Green |
|------|---------|-----|-------|
| Task 1 | `vitest run src/lib/admin/questions/import/planQuestionImport.test.ts` | `Failed to resolve import "./planQuestionImport"`, `Test Files 1 failed (1)  Tests no tests` | `Tests 11 passed (11)` |
| Task 2 | `vitest run src/lib/admin/questions/import/toEditorRow.test.ts` | `Failed to resolve import "./toEditorRow"`, `Tests no tests` | `Tests 15 passed (15)` |
| Task 3 | `vitest run src/lib/admin/questions/import/planPolicy.test.ts`, run against Task 2's planner with `planPolicy.ts` removed | `Tests 18 failed \| 7 passed (25)` | `Tests 25 passed (25)`; `src/lib/admin/questions` `452 passed` |

The no-op test runs four times, for JSON and for CSV under `default`, `all` and `none`. Each run covers 3 categories and 10 questions, one per question type. The stored `fx-q-text` carries a `jobs` key in `custom_data` and an empty `sv` name.

## Gates (exit codes)
| Gate | Exit |
|------|------|
| `yarn workspace @openvaa/frontend check` (0 errors, 0 warnings) | 0 |
| `yarn assert:comment-hygiene` | 0 |
| `yarn assert:unit-coverage` | 0 |
| eslint and prettier on the touched files | 0 |
| `command grep -rn "\$app/\|#lib/server/\|@supabase" import/*.ts` | prints nothing |
| `command grep -c "semanticDiff\|needsConfirmation" planPolicy.ts` | 4 |
| `command grep -c "keyBetween" planPolicy.ts` | 4 |
| staged-path guard on each commit | prints nothing |

## E2E
None in this plan. No route, component, spec or fixture imports these modules yet: `command grep -rln "admin/questions/import" apps/frontend/src/routes` prints nothing. Their first E2E coverage comes in 247-12. Project test-count deltas against the last full run are 0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `rowToFormModel`'s parameter type**
- **Found during:** Task 2.
- **Issue:** a created question has no row id or version, so its editor row could not be passed to `rowToFormModel` without a cast.
- **Fix:** `rowToFormModel` now takes `Omit<AdminQuestionEditorRow, 'id' | 'updated_at'> | null`, and `effectiveAllowOpen` takes the two columns it reads. Neither function reads an id or a version, so nothing changes at runtime.
- **Files modified:** `questionForm.ts`, which is outside the plan's file list.
- **Commit:** `089d4256e`

**2. [Plan text] The `toEditorRow` signature has no `categoryTypes` argument**
- The adapter needs only the snapshot to tell a stored category from one the import creates (`new:<external_id>`), so the argument would go unused. `toEditorRow` returns `ImportEditorRow`, whose `id` and `updated_at` are optional.

**3. [Rule 1 - Type honesty] The commit's item types**
- `BulkImportQuestionItem` requires `category` and allows no `null`, so it cannot describe an update that carries only the changed keys, or a cleared key sent as `null`.
- `ImportCommit` therefore uses `ImportCommit(Category|Question)Item`.

**4. [Rule 2 - Correctness] Duplicates detected in the patch itself**
- The parse already refuses the second and later duplicates.
- The planner also finds duplicate `(kind, external id)` items in a posted patch and makes all of them `duplicate_external_id`, so the server never trusts the browser's parse.

**5. [Rule 1] A missing `type` answers `invalid_type`**
- zod 4 reports a missing enum value as `invalid_value`.
- A single-key issue on a key the merged item lacks is mapped to `invalid_type`, as the behaviour asks.

**6. [Rule 2] Policy additions beyond the bullets**
- `ImportNotice.column` locates table notices.
- A JSON `scientificId` notice is attached to its row by external id.
- `emptyOverStored` is limited to values the clear token can remove, so the notice never advises a token that would be refused. It is also skipped when dotted columns carry the value, which happens under `all`.

**7. [Orchestrator] STATE.md and ROADMAP.md**
- The plan says not to edit them. The orchestrator asked for them to be updated through `gsd-sdk query ... --ws admin-content`.
- REQUIREMENTS.md is untouched, because IO-02/04/05/06 span the phase.

## Notes for later plans
- **247-08 (server):**
  - Pass a count for every stored question; a missing count asks for acknowledgement.
  - Pass `answersFit` and `refusals` in a re-plan, and compare its `acknowledgeSet` with the posted `acknowledged`.
- **247-07 (RPC):**
  - Update items may carry `null` for a cleared key, and never carry `draft`.
  - A create's `sort_order` is always set.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- **T-247-21:** a test asserts that no commit item has a `project_id`, `id`, `image` or `updated_at` key.
- **T-247-22:** handled by readiness gates on creates, `questionSafetyIssues` on every create and update, and `not_ready` blocking the commit.
- **T-247-23:** evidence is recorded for every touched row and every created id.
- **T-247-24:** the commit carries `acknowledged`.
- **T-247-25:** absent rows are only counted, and updates never send `draft`.

## Self-Check: PASSED

- All eight created files and `questionForm.ts` exist.
- Commits `15cb63736`, `089d4256e` and `d8d421d39` are in `git log` and on `origin/feat/admin-content-editing`.
