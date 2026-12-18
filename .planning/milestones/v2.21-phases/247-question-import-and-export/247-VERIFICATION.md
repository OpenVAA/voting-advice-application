---
phase: 247-question-import-and-export
verified: 2026-12-16T14:40:00Z
status: human_needed
score: 5/5 roadmap success criteria verified (7/7 requirements, 21/21 decisions)
overrides_applied: 0
human_verification:
  - test: "A native speaker reads adminApp.import.json in da, et, fi, fr, lb and sv (243 strings each), and the import and export dialogs in fi and sv"
    expected: "Natural, correct wording; plural forms read right; no English left visible in the dialogs"
    why_human: "Key parity and non-English text are checked by script (243 keys in every locale; only placeholder-only and plural-selector strings equal English), but translation quality is not checkable by code"
  - test: "Open Import on /admin/questions with a large file (a few hundred rows with errors, notices and an acknowledgement) in light and dark scheme, desktop and mobile width"
    expected: "Summary then grouped sections (Errors, Needs acknowledgement, Create, Update, Unchanged collapsed); the preview scrolls inside the dialog; Commit's disabled reason is legible"
    why_human: "Axe scans pass in both schemes (10 E2E scans), but layout and readability of a long preview are visual"
  - test: "On a production build (docker-compose.dev.yml or the deployed container), import a file above 512 KB (up to the 5 MB / 5,000-row cap) through check and commit"
    expected: "No 413; the check and the commit complete"
    why_human: "D-20's BODY_SIZE_LIMIT=16M is configured (task-environment.json, both tfvars, docker-compose.dev.yml, tftest), but the E2E suite runs on the Vite dev server, which ignores it, and terraform is not installed here"
---

# Phase 247: Question Import and Export Verification Report

**Phase Goal:** An admin moves a project's questions and categories out and back in as JSON or a spreadsheet table, seeing exactly what an import will change before anything is written.
**Verified:** 2026-12-16
**Status:** human_needed
**Re-verification:** No, initial verification

## Goal Achievement

### Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | JSON export lossless, CSV one row per item with a column per localized field and locale, choice structure in a JSON cell with per-choice label columns by default (D-18), formula cells neutralised; an unchanged export re-imports with no changes and writes nothing | VERIFIED | `exportQuestions` in `routes/admin/(protected)/questions/importActions.server.ts` reads every category and question (no filter) through `questionInterchangeFromStoredRows`; `neutraliseCell`/`restoreCell` in `packages/app-shared/src/data/interchange/questionInterchangeClear.ts` (`'` prefix for `= + - @ \t \r` and `#CLEAR`); `commitImport` answers `nothing` (400) when the plan has no commit. E2E round trips for JSON, CSV under each Columns setting, XLSX, and the formula-name test, all green in `247-full` |
| 2 | Nordic Excel CSV (BOM, `;`) and JSON read; preview of create/update/unchanged, field-level changes and every row's errors; nothing written until a valid preview is committed | VERIFIED | `packages/app-shared/src/utils/csv.ts` strips the BOM and detects `,`/`;`/tab on the header row; decimal comma handled in table patch mode; `ImportPreview`/`ImportSummary`/`ImportRow`/`ImportChangeTable` render the plan; `importSession.svelte.ts` posts `checkImport` then `commitImport` only from a clean plan. E2E Nordic CSV and "invalid row … blocks the commit" green |
| 3 | Upsert by external id; absent columns and empty cells leave values unchanged; localized fields and `custom_data` merged; new rows draft unless `draft: false` and ready (D-02/D-03); updated rows keep status | VERIFIED | `mergeItem.ts`, `fieldChanges.ts`, `planPolicy.ts` (status, readiness via 245's `readiness.ts`); clear only through `#CLEAR`. E2E "edits, clears with the token and leaves an empty cell stored" and "new rows are drafts unless …; updated rows keep their status" green; DB values asserted in the spec |
| 4 | Missing category auto-created as draft in the same transaction, closest existing id in the preview; server re-validates, stamps the project, accepts only external-id references; a refused commit writes nothing and is reported in the admin's language | VERIFIED | `commitImport` re-parses with `QuestionImportPatchSchema`, re-reads the stored rows, re-runs the fits check and the planner, compares versions and the acknowledgement set, and writes the server's own plan. Migration `00039_admin_import_questions.sql`: `admin_import_questions` SECURITY INVOKER, `user_can(... 'project.edit_questions')` (42501), refuses `project_id`/`id`/`category_id`/uuid scope keys (22023), locks rows and checks versions (OV007), stamps `project_id` on every item, one `bulk_import` call. E2E "missing category creates it as a draft" asserts the new category's `draft=true` and the question in it; refusal codes mapped in `importMessages.ts` (7 locales) |
| 5 | XLSX in the CSV column layout, reader and writer lazy-loaded in the browser, never npm `xlsx`; phase closes on a green full E2E run | VERIFIED | `xlsx.ts` dynamically imports `read-excel-file/browser` and `write-excel-file/browser` (exact pins 9.3.25 / 4.1.9 in `apps/frontend/package.json`; no `xlsx` package); bundle grep finds no XLSX or import marker in any voter chunk (`247-16-gates.md`). `tests/e2e-runs/247-full`: `summary.json` 1140 total / 1140 passed / 0 failed / 0 flaky / 0 did not run, `exit` 0, no `VOID-host-suspend.txt`, `head` = `805200a9b`; no `apps/`, `packages/`, `tests/` or `infra/` change after that commit |

**Score:** 5/5 truths verified

### Decisions D-01 … D-21

All 21 traced to code (and, for each, at least one unit test or E2E test named in `evidence/247-16-full-run.md` § Decisions, spot-checked here). Notable code checks:

- D-07/D-12: `commitImport` refuses with `stale` when `plan.commit.versions` or `plan.acknowledgeSet` differ from the posted ones; the migration re-checks versions under row locks.
- D-13: one `admin_import_questions` call → one `bulk_import`; partial writes impossible.
- D-14/D-17: export reads the whole project, `imageCount` reported, images set to null before conversion.
- D-16: never deletes; `bulk_import` upsert only.
- D-19: `admin_question_answers_fit` is `STABLE SECURITY INVOKER`, writes nothing; the trigger and the function share `private.answer_fits_question_change`.
- D-20: `BODY_SIZE_LIMIT = "16M"` in `infra/modules/frontend-service/task-environment.json`, both tfvars, `docker-compose.dev.yml`.
- D-21: `exportQuestions`/`readSnapshot` call `questionInterchangeFromStoredRows(..., unservedLocales: 'drop')`; export notice `admin-export-unserved-locales`; import file notice `storedUnservedLocales`; `commitImport` writes `withStoredUnservedText(...)`, so stored unserved text is kept. Two E2E tests green.

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `apps/frontend/src/routes/admin/(protected)/questions/importActions.server.ts` | VERIFIED | Wired as `exportQuestions`, `checkImport`, `commitImport` in `+page.server.ts` through `adminFormAction` |
| `apps/frontend/src/lib/admin/questions/import/**` (planner, merge, session, read/write files, xlsx, unserved text, 6 components) | VERIFIED | Imported by `+page.svelte` (`ImportDialog`, `ExportDialog` mounted with `postAction`) |
| `apps/supabase/supabase/migrations/00039_admin_import_questions.sql` + pgTAP `84-admin-import-questions.test.sql` | VERIFIED | Called by `SupabaseAdminWriter.importQuestions` / `questionAnswersFit`; pgTAP 4148 PASS recorded |
| `packages/app-shared/src/data/interchange/` (patch schema, parse, paths, clear token, table) | VERIFIED | 382 tests pass (rerun here) |
| `apps/frontend/messages/<7 locales>/adminApp.import.json` | VERIFIED | 243 keys in each locale |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `+page.svelte` toolbar | Import/Export dialogs | `bind:this` + `postAction` (`fetch('?/<action>')` + `deserialize`) | WIRED |
| `importSession` | `checkImport` / `commitImport` | `postAction` | WIRED |
| `commitImport` | `admin_import_questions` | `writer.importQuestions` → `supabase.rpc` | WIRED |
| `checkImport` / `commitImport` | `admin_question_answers_fit` | `writer.questionAnswersFit` | WIRED |
| plan `fileNotices` / row notices | UI | `ImportPreview.svelte` / `ImportRow.svelte` via `importMessages.ts` | WIRED |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Frontend import code and server actions | `npx vitest run src/lib/admin/questions/import …/importActions.server.test.ts` | 19 files, 443 tests passed | PASS |
| Interchange package (CSV, table, clear token, patch) | `npx vitest run src/data/interchange src/utils/csv.test.ts` | 10 files, 382 tests passed | PASS |
| Full E2E | read `tests/e2e-runs/247-full/summary.json`, `exit`, `head` | 1140/1140, exit 0, not void, HEAD 805200a9b | PASS (not rerun; E2E excluded from this verification by instruction) |

### Probe Execution

No probe declared for this phase. Skipped.

### Requirements Coverage

| Requirement | Status | Evidence |
|-------------|--------|----------|
| IO-02 | SATISFIED | Truth 1; JSON/CSV(×3)/XLSX no-op round trips |
| IO-03 | SATISFIED | Truths 1–2; BOM/`;`/decimal comma, formula neutralising |
| IO-04 | SATISFIED | Truth 3 |
| IO-05 | SATISFIED | Truth 4; `closestExternalId.ts` |
| IO-06 | SATISFIED | Truth 2; D-10 layout; commit gated on errors and acknowledgement |
| IO-07 | SATISFIED | Truth 4; server re-parse, re-plan, project stamp in SQL |
| IO-08 | SATISFIED | Truth 5 |

No orphaned requirements: REQUIREMENTS.md maps exactly IO-02 … IO-08 to Phase 247.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `importActions.server.ts` (`checkImport`) | `const refusals = {}` | Reply field always empty | WARNING | D-08's "rows the database would refuse" is carried by the fits check (`answersFit`) and the browser planner's errors; the field is kept for the reply contract (247-08-SUMMARY says so). Any other database refusal surfaces only at commit, as `refusedInvalid`, with nothing written. Not a goal blocker; a candidate for removal or real use in Phase 248 |

No `TBD`/`FIXME`/`XXX`/`TODO`/placeholder markers in the phase's import code, interchange package or migration.

### Open items (informational)

- Migration number `00039` and pgTAP `84` collide with `origin/feat/multi-tenant-foundations` (`00039_feedback_refused_when_archived.sql`, `84-project-domains.test.sql`). Recorded in `247-16-numbers.md` as an operator merge-order item; Phase 248 CLOSE-04 re-checks numbers after the last rebase.
- `tests/e2e-runs/246-full` is absent in this container; the per-project baseline came from `246-18-expected.json`, which the green `246-full` matched. Accepted as known.

### Human Verification Required

1. **Native translation review.** Read `adminApp.import.json` in da, et, fi, fr, lb, sv and the dialogs in fi and sv. Expected: natural wording, correct plurals, no visible English. Why human: quality can't be checked by code.
2. **Long-preview layout.** Import a large file with errors, notices and an acknowledgement, in light/dark and at desktop/mobile width. Expected: sections in D-10 order, scrolling inside the dialog, a legible reason for a disabled Commit. Why human: visual.
3. **Body limit in production.** On a production build, import a file above 512 KB. Expected: no 413. Why human: the E2E dev server ignores `BODY_SIZE_LIMIT`, and terraform is not installed here.

### Gaps Summary

No blocking gaps. Every success criterion, requirement and decision is backed by code that exists, is wired and carries real data, and the phase closes on a complete green full run (1140/1140 = 246-full 1114 + 26). The status is human_needed only because of the three items above.

---

_Verified: 2026-12-16T14:40:00Z_
_Verifier: Claude (gsd-verifier)_
