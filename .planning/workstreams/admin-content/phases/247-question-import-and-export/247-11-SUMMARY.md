---
phase: 247-question-import-and-export
plan: 11
subsystem: admin-questions-import
tags: [import, export, dialog, svelte5, a11y, state-machine]
requires:
  - phase: 247-08
    provides: "exportQuestions, checkImport, commitImport action replies"
  - phase: 247-09
    provides: "readImportFile, IMPORT_ACCEPT, MAX_IMPORT_*, exportBlob, exportFileName, downloadBlob, issueMessage, noticeMessage, commitRefusalKey, fileLine"
  - phase: 247-10
    provides: "ImportSummary, ImportRow, ImportChangeTable"
provides:
  - "importSession.svelte.ts: createImportSession, ImportSession; types ImportPostAction, ImportActionReply, ImportStep, ImportFileError, ImportParsedFile, ImportBanner, ImportResult, ImportCommitReason, ImportSessionOptions"
  - "ExportDialog.svelte (+ ExportDialogProps, ExportFormat, ExportOutcome, ExportedQuestions)"
  - "ImportPreview.svelte (+ ImportPreviewProps, ImportPreviewFile)"
  - "ImportDialog.svelte (+ ImportDialogProps)"
  - "fixtures/importFiles.ts: edited export files and action replies for tests"
affects: [247-12, 247-15, 247-16]
tech-stack:
  added: []
  patterns:
    - "Dialog step logic as a class of runes in a .svelte.ts module, driven by a postAction prop, tested without the DOM"
    - "A run counter drops any reply that arrives after a newer run or a reset"
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/import/importSession.svelte.ts
    - apps/frontend/src/lib/admin/questions/import/importSession.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/import/fixtures/importFiles.ts
    - apps/frontend/src/lib/admin/questions/import/components/ExportDialog.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ExportDialog.type.ts
    - apps/frontend/src/lib/admin/questions/import/components/ExportDialog.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportPreview.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportPreview.type.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportPreview.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportDialog.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportDialog.type.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportDialog.svelte.test.ts
  modified:
    - apps/frontend/src/lib/admin/questions/import/components/index.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportSummary.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportSummary.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportRow.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportRow.svelte.test.ts
key-decisions:
  - "[Phase 247] The import's postAction answers a structural ImportActionReply declared in importSession.svelte.ts, because SvelteKit 3 exports ActionResult only from $app/forms, which the import modules must not import; the kit's ActionResult is assignable to it"
  - "[Phase 247] A file whose parse refused items is previewed as one error row per refused item, built from the parse issues alone, with no commit and the server check pending; a parse issue naming no item (no collection position and no table row) is a file-level problem and stays on step 1 as the file field's error"
  - "[Phase 247] A commit reply maps to banners by type and status only: 409 stale and 400 nothing are stale (nothing with count 0), refusedAnswers its own, refusedInvalid / 422 invalid / refusedRows refusedInvalid, status 403 forbidden, anything else failed"
  - "[Phase 247] Export reads the export when the dialog opens and reads it again on Download when that read failed; refusedRows is worded with the counts by kind and one reason per code (missing_external_id as issues.empty_external_id, unresolved_reference as issues.unknown, since the reply names rows by uuid)"
  - "[Phase 247] The summary's absent-rows sentence is left out while the server check is pending, since the stored rows have not been read"
requirements-completed: []
duration: 15min
completed: 2026-12-15
---

# Phase 247 Plan 11: Export and Import dialogs Summary

**Both dialogs are built and tested, ready for 247-12 to mount on `/admin/questions`. The Export dialog offers JSON or CSV with CSV chosen first, shows a Columns select for CSV, notes the images left out, and downloads a file built in the browser. The Import dialog keeps its step logic in a DOM-free rune session. A file goes through the browser parse and then the server check and planning. The preview shows its sections and the acknowledgement, and the commit runs as one request with stale, refusal and result handling. Axe runs in every state.**

## Performance
- Started at about 17:47Z and finished at about 18:01Z.
- 3 tasks and 3 code commits. 12 files created, 5 modified.

## Task Commits
1. **Task 1, Export dialog and import session:** `eaed5cffe`
2. **Task 2, Import preview body:** `9cad4888d`
3. **Task 3, Import dialog:** `06b2b78ed`

## Dialog designs
- **ExportDialog** uses the kit's default actions. `onConfirm` returns a promise, which holds the dialog open while the file is built, and a returned string keeps it open with the error banner.
  - Opening the dialog posts `exportQuestions`, so the image notice can show before Download.
  - Format is a `RadioGroup` (`admin-export-format`) whose hint sits under the chosen option. JSON comes first and gets the autofocus; CSV is selected by default. There is no XLSX option yet.
  - `admin-export-expansion` is rendered only for CSV.
  - The image notice `admin-export-images-omitted` is a `static` info banner.
  - Download builds the file with `exportBlob`, names it with `exportFileName(projectName, ext, new Date())`, calls `downloadBlob`, reports through `onExported({ fileName, categories, questions, imageCount })`, and closes. The kit returns focus to the opener.
- **ImportDialog** passes the kit's `actions` snippet with kit `Button`s. The `pending` prop is `session.pending`, which holds the dialog open, disables Cancel and blocks Escape.
  - Choose and checking share one `admin-import-check` button element, so focus stays on Check file while the check runs.
  - The preview shows `admin-import-commit`, disabled while `{uid}-commit-reason` gives the reason.
  - The result step shows a single `admin-import-close`. Cancel is `admin-import-cancel`.
  - One `<h3 tabindex="-1">` heading carries the step text. An `$effect` on `session.step` moves focus with `requestAnimationFrame`:
    - When the step becomes `choose`, focus goes to the file field.
    - From `choose` to `checking`, focus does not move.
    - On any other step change, focus goes to the heading.
    - Nothing moves while the dialog is closed.
  - A refused file sends focus back to the field.
  - The box is `boxClass="sm:max-w-5xl"`. There is no navigation, no `goto` and no `view-transition-name`.
- **ImportPreview** is presentational and has no session and no `postAction`.
  - It shows the file line, then the file notices once (`admin-import-file-notice`), then `ImportSummary`.
  - The rows sit in a focusable `role="region"`, `max-h-[50vh] overflow-y-auto`, with an sr-only `h3`.
  - Errors, Needs confirmation, Create and Update are `<section>`s. Unchanged is a closed `<details>` whose rows are compact unless they carry notices.
  - Each row appears in exactly one section. The precedence is error, then acknowledge, then create, update or unchanged.
  - `admin-import-acknowledge` is rendered only when `acknowledgeSet` is non-empty.

## Session API (`createImportSession({ postAction, locales, defaultLocale, onImported })`)
- **State:**
  - `step`, `checkFailed`, `acknowledged` and `pending` are `$state`.
  - `fileError`, `read`, `stored`, `plan`, `banner` and `result` are `$state.raw`, because the planner `structuredClone`s its input and deep proxies cannot be cloned.
  - `serverCheckPending` is `$state`.
  - `commitReason` is `$derived` and is the first of: `errors { count }`, `checking`, `nothing`, `acknowledge`, or `null`.
- **Methods:**
  - `choose(file)` and `checkAgain()`.
  - `setAcknowledged(value)`.
  - `commit()`, which posts `{ patch, versions: plan.commit.versions, acknowledged: plan.acknowledgeSet }` once and only when `commitReason` is null.
  - `recheck()` reads and checks the same file again.
  - `chooseAnother()` and `reset()`.
- Every rebuild resets `acknowledged`. A run counter drops any reply that arrives after a newer run or a reset, so closing the dialog during a check writes nothing.

## States tested
- **importSession (19 tests, no DOM):**
  - initial state
  - refused file (missing, wrong type)
  - file issues
  - parse errors: preview with the server check pending and no post
  - clean file: checking, then preview, with the payload `{ patch }` only
  - failed check, then Check again with the same payload
  - each commit reason in order
  - acknowledgement reset on recheck and on choose
  - commit payload, result and `onImported`
  - no post while disabled
  - stale with count, then recheck
  - each of the six refusal mappings
  - reset dropping a late check, and chooseAnother
- **ExportDialog (9 tests, axe in the CSV, JSON, image notice, refusal and failure states):**
  - post on open, scope, radios, focus and select options
  - JSON removes Columns
  - image notice present and absent
  - CSV download with its name, blob type, outcome, close and focus
  - JSON download
  - refusedRows banner with no download
  - null and 500 failure, with the export read again
- **ImportPreview (7 tests, axe for errors only, every section with the acknowledgement, no changes, and Unchanged opened):**
  - section order and one section per row
  - acknowledgement prop and callback
  - file notice placement
  - server check pending, and the category name on update rows
- **ImportDialog (14 tests, axe on step 1 with a file error, checking, failed check, preview with errors only, every section with the acknowledgement, the acknowledgement-reason preview, no changes, stale and result):**
  - wide box and field focus
  - `file.missing` with focus back on the field
  - wrong type
  - checking with the same Check file element, Cancel disabled and Escape held
  - Check again
  - reason errors, nothing and acknowledge; ticking enables the commit; the commit payload and `onImported`
  - Choose another file clears and focuses the field
  - closing before the commit posts nothing more and returns focus to the opener
  - stale: alert, focus on Import changes, recheck rebuilds
  - refusedAnswers with recheck; forbidden without
  - result step: non-zero lines, single Close, focus back to the opener
- **ImportSummary and ImportRow (+2 tests):** the absent-rows sentence is hidden while the check is pending; a row with no external id and no name gets a location title.
- **Red runs:**
  - Task 1: `Failed to resolve import "./importSession.svelte"` and `"./ExportDialog.svelte"`, `Tests no tests`.
  - Task 2: `Failed to resolve import "./ImportPreview.svelte"`, plus `Tests 2 failed | 14 passed (16)` for the summary and row additions.
  - Task 3: `Failed to resolve import "./ImportDialog.svelte"`.
- **Green:** `src/lib/admin/questions/import` gives `Test Files 16 passed (16)  Tests 361 passed (361)`.

## Gates (exit codes)
| Gate | Exit |
|------|------|
| `yarn workspace @openvaa/frontend check` (2896 files, 0 errors, 0 warnings) | 0 |
| `yarn assert:admin-kit-markup` (172 files, 0 findings) | 0 |
| `yarn assert:comment-hygiene` | 0 |
| `yarn assert:unit-coverage` (0 violations) | 0 |
| eslint and prettier on `lib/admin/questions/import` | 0 |
| `command grep -rn '@html\|view-transition-name'` on `import/` | prints nothing |
| `command grep -n '\$app/'` on the session and the components | prints nothing |
| `admin-import-commit\|acknowledge\|stale\|recheck` count in the components | 4 (Dialog 3, Preview 1) |
| staged-path guard on each commit | prints nothing |

## E2E
None in this plan. `command grep -rn "ImportDialog\|ExportDialog" apps/frontend/src/routes` prints nothing (exit 1): neither dialog is mounted yet. 247-12 mounts both on `/admin/questions`, and its `admin-questions` E2E covers them.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `ActionResult` is not exported from `@sveltejs/kit`**
- **Found during:** Task 1's `check`.
- **Issue:** SvelteKit 3 declares `ActionResult` only in `$app/forms`, and the plan bars `$app/*` from these modules.
- **Fix:** `ImportActionReply` is declared structurally in `importSession.svelte.ts`. The kit's type is assignable to it, so the page's `postAction` fits unchanged.
- **Commit:** `eaed5cffe`

**2. [Rule 1 - Bug] Deep `$state` proxies broke the planner's `structuredClone`**
- **Found during:** Task 1's green run (`DataCloneError`).
- **Fix:** The data fields are `$state.raw`. They are always replaced whole and never mutated.
- **Commit:** `eaed5cffe`

**3. [Rule 2 - Correctness] Parse-error previews**
- The planner does not take parse issues, so the session builds the parse-error plan itself.
- **Fix, in files outside the plan's list:**
  - `ImportSummary` hides `summary.absent` while the server check is pending. Otherwise it would claim that every stored row is in the file before any were read.
  - `ImportRow` titles an item with no external id and no name by its place in the file, and leaves the empty id out of the meta line. Without this, the item would get an empty heading.
- **Commit:** `9cad4888d`

**4. [Test data] `fixtures/importFiles.ts`**
- A new test-data module beside `storedSnapshot.ts`. It holds the edited export files and the reply builders that the four test files share.

**5. [Naming] `ImportPreview` takes `idPrefix` and `serverCheckPending`**
- The plan lists the props as `ids` and leaves out `serverCheckPending`. The preview needs `serverCheckPending` for the summary sentence, and `categoryNames` for update rows.
- The refusal banner's test id is `admin-import-refused` and the file-level notice's is `admin-import-file-notice`. The UI-SPEC names neither.

**6. [Orchestrator] STATE.md and ROADMAP.md**
- Updated through `gsd-sdk query … --ws admin-content` instead of the plan's "never edit".
- IO-02 to IO-06 stay unmarked because they span the phase.

## Notes for 247-12
- Mount both dialogs with the page's existing `postAction`.
- `ExportDialog` takes `counts` from the list data, and its `onExported` writes the page banner `export.done` (+ `export.doneImages`).
- `ImportDialog`'s `onImported` should `invalidateAll()` and set `result.pageBanner`. `onImported` fires on commit success, before Close.

## Known Stubs
None. XLSX is absent by design until 247-15.

## Threat Flags
None beyond the plan's register:
- **T-247-47:** file text renders as interpolation only, with no `{@html}` (grep).
- **T-247-48:** neither dialog navigates and there is no `view-transition-name` (grep).
- **T-247-49:** banners are worded through `commitRefusalKey` or fixed keys, by reply type and status only.

## Self-Check: PASSED
- All 12 created files exist.
- Commits `eaed5cffe`, `9cad4888d` and `06b2b78ed` are in `git log` and pushed to `origin/feat/admin-content-editing`.
