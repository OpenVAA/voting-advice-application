---
phase: 247-question-import-and-export
plan: 08
subsystem: admin-questions-import
tags: [import, export, server-actions, admin-writer, rpc, staleness, answer-fit]
requires:
  - phase: 247-06
    provides: "planQuestionImport, ImportStoredSnapshot, ImportEvidence, ImportCommit, mergeQuestion"
  - phase: 247-07
    provides: "admin_import_questions(p_project_id, p_data, p_versions), admin_question_answers_fit(p_project_id, p_questions)"
provides:
  - "app-shared: AdminQuestionCategoryInterchangeRowSchema, AdminQuestionInterchangeRowSchema, ADMIN_QUESTION_(CATEGORY_)INTERCHANGE_COLUMNS, QuestionAnswersFitSchema, QuestionImportResultSchema"
  - "SupabaseAdminWriter: readQuestionInterchangeRows, readScopeExternalIds, readProjectName, questionAnswersFit, importQuestions; outcome types QuestionInterchangeRowsOutcome, ScopeExternalIdsOutcome, AnswersFitOutcome, ImportQuestionsOutcome (+ AnswersFitItem, QuestionCategoryInterchangeRow, QuestionInterchangeRow, ScopeExternalIdRow)"
  - "importActions.server.ts: exportQuestions, checkImport, commitImport (registered on /admin/questions)"
affects: [247-09, 247-11, 247-12, 247-16]
tech-stack:
  added: []
  patterns:
    - "Server check and commit re-run the browser's planner on rows they have just read; the commit sends only the server plan's items"
    - "Fits candidates = update rows of a verdict-free plan, for answered questions, whose merged type, choices or selection bounds differ; each sent with only the changed values"
key-files:
  created:
    - apps/frontend/src/routes/admin/(protected)/questions/importActions.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/importActions.server.test.ts
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-08-e2e.md
  modified:
    - packages/app-shared/src/data/schemas/questionAdmin.schema.ts
    - packages/app-shared/src/data/schemas/questionAdmin.schema.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
    - apps/frontend/src/lib/api/adminWriter.ts
    - apps/frontend/src/routes/admin/(protected)/questions/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/page.server.test.ts
key-decisions:
  - "[Phase 247] checkImport and commitImport answer 422 refusedRows (as the export does) when a stored row cannot be read in the interchange format, since no import can be planned against it; a failed counts read is 500 failed rather than planning with every question uncounted"
  - "[Phase 247] commitImport checks in order: plan errors (422 invalid { rows }), nothing to commit (400 nothing), evidence differing from posted versions (409 stale { count }), acknowledgement set differing (409 stale { count }); an RPC OV007 answers 409 stale { count: 0 }"
  - "[Phase 247] The export groups questions by their category's position (stable within the stored key order); counts in the snapshot are null for a question admin_question_answer_counts gives no row"
  - "[Phase 247] ImportEvidenceSchema lives privately in importActions.server.ts (strict, updated_at a non-empty string or null), not in importPlan.type.ts"
requirements-completed: []
duration: 30min
completed: 2026-12-15
---

# Phase 247 Plan 08: Server-side export, check and commit Summary

**Three gated form actions on `/admin/questions`. `exportQuestions` exports the whole project as one canonical interchange document. `checkImport` re-parses a posted patch, plans it against freshly read rows, and gets the database's answer-fit verdicts for the questions that need them. `commitImport` re-plans on a fresh read, refuses stale or unacknowledged plans, and sends only its own plan's items to `admin_import_questions` in one call. All of it runs on the admin's own session, and every refusal is a fixed code.**

## Performance
- Started at about 16:59Z and finished at about 17:28Z.
- 2 tasks, 3 commits (two code, one E2E evidence).

## Task Commits
1. **Task 1: writer reads, answer-fit check and import RPC:** `4a3475095`
2. **Task 2: the export, check and commit actions:** `09104a5b8`
3. **Task 2, step 6: targeted E2E evidence:** `ad8467e9c`

## Writer methods (SupabaseAdminWriter)
| Method | Call | Outcome |
|--------|------|---------|
| `readQuestionInterchangeRows()` | `scopedFrom` reads of both tables with every column the interchange mapper reads, plus `updated_at` and `image`; ordered `sort_order` (unset last), then `id`; paged | `{ success, categories, questions, imageCount }`. The image is counted, then dropped from each row. A row failing the strict schema is a `failure`, logged by column path |
| `readScopeExternalIds()` | `scopedFrom('elections' \| 'constituencies').select('id, external_id')` | `{ success, elections, constituencies }` or `failure` |
| `readProjectName()` | `supabase.from('projects').select('name').eq('id', this.projectId)` (`projects` is on the guard's non-scoped list) | the name, or `null` when there is no row, an error, or a blank name |
| `questionAnswersFit(items)` | `rpc('admin_question_answers_fit', { p_project_id: this.projectId, p_questions })` | `{ success, fits: Record<externalId, boolean> }` or `failure` (error, null, row out of shape, or a thrown call) |
| `importQuestions(items, versions)` | `rpc('admin_import_questions', { p_project_id: this.projectId, p_data, p_versions })` | `imported { created, updated }` (summed over both collections, after a strict parse of the counts); OV007 → `changed`, OV012 → `answers`, 42501 → `forbidden`, P0001/23514/22023 → `invalid`, else `failure`; a thrown call → `failure`. Only the call and the SQLSTATE are logged |

Every `updated_at` is passed through exactly as PostgREST delivered it, never through `Date`.

## Action replies
- **exportQuestions:**
  - Success is `{ type: 'exported', document, imageCount, projectName, categories, questions }`.
  - If any interchange issue other than `image_omitted` comes up, the reply is `fail(422, { type: 'refusedRows', items: [{ kind, id, code }] })` with no document. Each item is named by its row uuid.
  - A failed read gives `fail(500, { type: 'failed' })`.
- **checkImport:** takes a `payload` field holding `{ patch }`.
  - The payload is refused with `fail(400, { type: 'invalid' })` before any read when it is missing, not JSON, not strict, has more than 5,000 items, carries `project_id`, or uses a uuid reference.
  - Success is `{ type: 'checked', stored, counts, answersFit, refusals }`.
  - `counts` are keyed by external id as `{ candidates, parties }`, or `null`.
  - A row the format cannot carry gives `refusedRows` (422).
  - A failed read or a failed fits check gives 500 `failed`.
- **commitImport:** takes a `payload` field holding `{ patch, versions, acknowledged }`.
  - Plan errors give `fail(422, { type: 'invalid', rows })`.
  - A plan with no commit gives `fail(400, { type: 'nothing' })`.
  - Evidence that differs from the plan gives `fail(409, { type: 'stale', count })`, where `count` is the number of rows whose evidence is missing, extra or different.
  - An acknowledged set that differs from the plan's `acknowledgeSet` gives `fail(409, { type: 'stale', count })`, where `count` is the size of the symmetric difference.
  - After those checks the plan's `commit.items` and `commit.versions` are sent to the RPC. Its outcomes map like this:
    - `changed` → 409 `stale { count: 0 }`
    - `answers` → 422 `refusedAnswers`
    - `invalid` → 422 `refusedInvalid`
    - `forbidden` → 403
    - `failure` → 500 `failed`
    - success → `{ type: 'imported', created, updated, draftCategories, drafts }`. `drafts` counts the created questions whose commit item has `draft: true`.
- **All three:** the `adminFormAction` gate runs before the form is read, so 401 and 403 are answered with the writer left uncalled.

## How fits candidates are chosen
1. Plan once without verdicts.
2. Take the `update` question rows whose stored question is answered: the count is `null` (uncounted), or candidates plus parties is above 0.
3. For each one, merge the patch with `mergeQuestion`, the same merge the planner uses, and compare the result with the stored interchange item:
   - the `type` differs; or
   - the `choices` differ (by `isEqualJson`); or
   - the type after the import is `preferenceOrder` or `multipleChoiceCategorical`, and `custom_data.minSelections` or `custom_data.maxSelections` differs. This mirrors `private.question_change_rechecks_answers`.
4. Send only the values that change: `type`, `choices` (a removed value as `null`), and the whole merged `custom_data` when the bounds change. That matches what the commit writes, because the RPC fills in the stored values for any key left out.
5. When there are no candidates, the RPC is not called. Verdicts for external ids that were not asked about are dropped.

## Red and green unit runs
| Step | Command | Red | Green |
|------|---------|-----|-------|
| Task 1 schemas | `vitest run src/data/schemas/questionAdmin` (app-shared) | `Tests 8 failed \| 41 passed (49)` | `src/data/schemas` `194 passed` |
| Task 1 writer | `vitest run src/lib/api/adapters/supabase/adminWriter`, run against HEAD's writer | `Tests 28 failed \| 147 passed (175)` | `Tests 175 passed (175)` |
| Task 2 actions | `vitest run …/importActions.server.test.ts` with the module removed | `Cannot find module …/importActions.server`, `Tests no tests` | `Tests 43 passed (43)` |
| Task 2 registration | `vitest run …/page.server.test.ts` | `Tests 2 failed \| 53 passed (55)` | `src/routes/admin/(protected)/questions` plus `src/lib/admin/questions/import`: `331 passed` |

## Gates (exit codes)
| Gate | Exit |
|------|------|
| `yarn workspace @openvaa/app-shared build` | 0 |
| `yarn workspace @openvaa/frontend check` (0 errors, 0 warnings) | 0 |
| `yarn assert:project-scoped-queries` | 0 (0 violations) |
| `yarn assert:adapter-casts` | 0 |
| `yarn assert:comment-hygiene` | 0 |
| `yarn assert:unit-coverage` | 0 |
| eslint and prettier on the touched files | 0 |
| `command grep -n "service_role\|createServiceClient\|SUPABASE_SERVICE" importActions.server.ts` | prints nothing |
| `new Date` / `Date.parse` in the writer | only the job store's existing `start_time` and `end_time`; none in the new methods |
| staged-path guard on each commit | prints nothing |

## E2E
- Run `247-08-admin-questions`: wrapper exit 0, not void. The applied gate gave verdict OK (00001..00039).
- 68 of 68 passed. That includes `admin-questions` 66 of 66, a delta of 0 against `246-full`, with no title changes.
- `project-pins` exited 0.
- Details are in `evidence/247-08-e2e.md`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Correctness] Strict result schemas for the two RPCs**
- `QuestionAnswersFitSchema` and `QuestionImportResultSchema` were added to `questionAdmin.schema.ts`, so neither RPC's reply is read unparsed.

**2. [Rule 1 - Type honesty] Rows lacking an image key**
- The writer answers rows without `image`, so `questionInterchangeFromStoredRows` is given `image: null`.
- That means `image_omitted` never arises server-side. The image count comes from the writer instead.

**3. [Rule 2 - Correctness] Stored rows the format cannot carry, in check and commit**
- The plan only specifies `refusedRows` for the export. Check and commit cannot build a snapshot from such rows either, so they answer the same 422 reply rather than 500.

**4. [Rule 1] Order of commit checks**
- Plan errors and "nothing to commit" are checked before the evidence comparison, because a plan with errors has no evidence to compare.

**5. [Plan text] `ImportEvidenceSchema` location**
- It is defined privately in `importActions.server.ts`, with `satisfies z.ZodType<ImportEvidence>`, rather than in `importPlan.type.ts`, which holds only types.

**6. [Plan text] `readProjectName`**
- The project name is plain text in the schema, not localized, so the method answers `string | null`.
- `projects` was already on `NON_PROJECT_SCOPED_TABLES`, so the guard needed no allowlist change.

**7. [Orchestrator] STATE.md and ROADMAP.md**
- These are updated through `gsd-sdk query … --ws admin-content`. IO-02/05/06/07 stay unmarked because they span the phase.

## Notes for later plans
- **`refusals` is always `{}` today.** The server has no static row refusal beyond the fits verdict, which reaches the plan as `answersFit` and `refused_answers`. A database refusal that still arrives at commit comes back as `refusedInvalid`. The field is kept so the reply shape matches 247-11's contract.
- **247-11:** post `payload` as JSON in one form field:
  - `checkImport` takes `{ patch }`.
  - `commitImport` takes `{ patch, versions: plan.commit.versions, acknowledged: plan.acknowledgeSet }`, built from the browser plan after merging the server's snapshot, counts and verdicts.

## Known Stubs
None.

## Threat Flags
None beyond the plan's register:
- **T-247-33:** gate-first tests for all three actions, for both 401 and 403.
- **T-247-34:** a tampered body is refused (400), and only `plan.commit.items` reaches the RPC.
- **T-247-35:** the project comes from the adapter, and `uuid_reference` is refused.
- **T-247-36:** the evidence and acknowledgement comparisons (409), and OV007.
- **T-247-37:** fixed codes, and logs that carry the SQLSTATE only (`withCapturedLogs`).
- **T-247-38:** the 5,000-item cap.

## Self-Check: PASSED
- `importActions.server.ts`, its test and `evidence/247-08-e2e.md` all exist.
- Commits `4a3475095`, `09104a5b8` and `ad8467e9c` are in `git log` and on `origin/feat/admin-content-editing`.
