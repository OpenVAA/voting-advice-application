---
phase: 247-question-import-and-export
plan: 12
subsystem: admin-questions-import
tags: [import, export, e2e, toolbar, svelte5, playwright]
requires:
  - phase: 247-11
    provides: "ImportDialog, ExportDialog, ImportResult, ExportOutcome"
  - phase: 247-08
    provides: "exportQuestions, checkImport, commitImport actions"
provides:
  - "Import questions / Export questions on /admin/questions, with page banners"
  - "upload icon (icons.ts + svg/material/upload.ts)"
  - "tests/tests/fixtures/admin/adminQuestionImport.ts: createAdminQuestionImportDialog, createAdminQuestionExportDialog (fixtures adminQuestionImport / adminQuestionExport)"
  - "IMPORT_TEST_IDS, EXPORT_TEST_IDS, ImportSectionKind in adminQuestionsData.ts"
  - "steps writeQuestionNameIn(id, locale, text) and seedProjectLocaleQuestion(key)"
affects: [247-13, 247-14, 247-16]
tech-stack:
  added: []
  patterns:
    - "E2E download read through page.waitForEvent('download') and fed back through setInputFiles"
key-files:
  created:
    - apps/frontend/src/lib/components/icon/svg/material/upload.ts
    - tests/tests/fixtures/admin/adminQuestionImport.ts
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-12-e2e.md
  modified:
    - apps/frontend/src/lib/components/icon/icons.ts
    - apps/frontend/src/routes/admin/(protected)/questions/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/page.svelte.test.ts
    - tests/tests/utils/adminQuestionsData.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
key-decisions:
  - "The import/export E2E block removes the spec's owned rows first and seeds its own rows in the project's locales: the owned rows carry names in seven catalogue locales, and the export refuses (422 refusedRows, invalid_locale) a stored text in a locale the project does not have"
  - "A project holding stored text in a locale outside its own cannot be exported or checked for import at all; whether the export should drop or refuse such keys is left as an open product question for the phase verifier"
  - "The import page object's rowFor matches a preview row on its data-external-id exactly, since a question row also names its category's external id in its text"
requirements-completed: []
duration: 85min
completed: 2026-12-15
---

# Phase 247 Plan 12: Import and export on the question list Summary

**The question list now has Import questions (`upload` icon) and Export questions (`download` icon) after Add category. Export is disabled with `export.nothing` while the project has no category. Both dialogs are mounted on the page. A saved import runs `invalidateAll` and writes `result.pageBanner` to the page banner, and an export writes `export.done`, plus `export.doneImages` when images were left out. Four new browser tests prove the round trip with no changes for JSON and for CSV under each Columns setting (Default, All, None). They also prove that a Nordic spreadsheet CSV reads with its decimal comma, and that a `=SUM(1)` name is written as `'=SUM(1)` and reads back unchanged.**

## Performance
- Started at about 17:58Z and finished at about 19:25Z, roughly 85 minutes, most of it spent in E2E runs.
- 2 tasks. Two files created and four modified in the app and the tests, plus the evidence file.

## Task Commits
1. **Task 1, toolbar, dialogs, banners and the upload icon:** `4ad42b7a4`.
   - The orchestrator's WIP `adc9ff24a` removed the wiring by mistake (see Deviations). `fb0d30020` restored it byte for byte.
2. **Task 2, page object and round-trip tests:** the orchestrator committed this work and pushed it as WIP while the runs were in flight. No separate `test(247-12)` commit was left to make.
   - `adc9ff24a`: page object, steps and the four tests.
   - `06c94f53e`: the owned-row fix.
   - `86a20588c`: the exact `rowFor` match.
   - `44f2d6b58`, `1ebfc103e` and `1515421c8`: applied-version evidence and the orchestrator's handoff.
3. **Evidence:** `4cb179e29` (`docs(247-12): targeted E2E`).

## What was built
- **Page (`+page.svelte`).**
  - Import has no disabled state. Export is `disabled` with `disabledReasonId` pointing at a `small-info` `<p>` while `data.categories.length === 0`.
  - Opening either dialog clears the page status. Each dialog is bound with a `bind: keep` comment.
  - Props:
    - `postAction` is the page's own.
    - `locales` and `defaultLocale = locales[0]` come from `projectLocales()`.
    - The export's `counts` come from `data`.
  - The dialogs never navigate, and the kit returns focus to the opener.
- **Unit tests (`page.svelte.test.ts`, +6, 58 in all).** They are driven through the real dialogs with a fetch stubbed per action, and cover:
  - the toolbar order Add category, Import, Export, Reorder;
  - ghost `normal` buttons whose icons have loaded (the upload path is asserted);
  - Export disabled with its reason while Import stays enabled, with axe;
  - each dialog opened, and focus back on the button when it closes, with axe;
  - an import committed through check and commit, with `invalidateAll` called once and the `pageBanner` text shown;
  - an export downloaded (`downloadBlob` mocked), with the `done` and `doneImages` banner text.
  - Red run: 6 failed, because the buttons were absent. Green run: 61 passed, together with the icon tests.
- **E2E page objects (`adminQuestionImport.ts`):**
  - **Export:** `open`, `chooseFormat`, `chooseExpansion`, `imagesNotice`, and `download`, which answers `{ fileName, bytes }` through `waitForEvent('download')`.
  - **Import:** `open`, `choose` (through `setInputFiles`), `check` (waits for the preview or the field's `aria-invalid`), `section`, `rows`, `rowFor(externalId)`, `acknowledge`, `commit`, `recheck`, `close`, `cancel`, and `commitReason`, which asserts the commit is disabled and answers the text of its `aria-describedby`.
  - Both are registered as test-scoped fixtures, and the fixture module's doc lists them.

## E2E
Every run is in `evidence/247-12-e2e.md`.
- **Red:** `247-12-red2`, wrapper exit 1. All 4 new tests failed, waiting 180 s for `admin-questions-export` or `admin-questions-import`, with the page set back to its pre-wiring state in the working tree. The other 66 passed.
  - `247-12-red` did not finish: it was killed by the agent's own 10-minute background limit (exit 143), so it is not evidence.
- **Green:** `tests/e2e-runs/247-12-green3`, wrapper exit 0, no void marker.
  - The run had 72/72.
  - `admin-questions` had **70/70**, with 0 failed and 0 did not run.
  - That is **+4** against `246-full` (66) and +4 against 247-08 (66).
- **New titles (pins):**
  - `import and export › import: a project exported as JSON imports back with no changes`
  - `import and export › import: a project exported as CSV with each Columns setting imports back with no changes`
  - `import and export › import: a CSV a Nordic spreadsheet saved, with semicolons, decimal commas and a byte-order mark, reads with its numbers parsed`
  - `import and export › import: a name that reads as a formula is exported neutralised and imports back unchanged`
- **Pins:** `project-pins.mjs tests/e2e-runs/247-12-green3 admin-questions --baseline tests/e2e-runs/246-full` exits 0 (`verdict: OK`).
- **Owned rows:** the afterAll assertion that no owned row is left still passes. The Nordic test asserts that `leftovers()` is unchanged after Cancel, so nothing is written.

## Gates (exit codes)
| Gate | Exit |
|------|------|
| `yarn workspace @openvaa/frontend check` (2897 files, 0 errors, 0 warnings) | 0 |
| `yarn assert:admin-kit-markup` (174 files, 0 findings) | 0 |
| `yarn assert:comment-hygiene` | 0 |
| `yarn assert:unit-coverage` | 0 |
| frontend eslint and prettier on the four Task 1 files | 0 |
| tests eslint and prettier on the four Task 2 files; `npx tsc -p tests --noEmit` | 0 |
| `grep -rn "view-transition-name\|goto(" lib/admin/questions/import` | prints nothing |
| `grep -c "ImportDialog\|ExportDialog" +page.svelte` | 5 |
| `grep -c "waitForEvent('download')" adminQuestionImport.ts` | 1 |
| staged-path guard on each executor commit | prints nothing |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug, test data] The owned rows made the whole project unexportable**
- **Found during:** Task 2's first green run (`247-12-green`, 4 failed).
- **Issue:** `exportQuestions` answered 422 `refusedRows`, and `checkImport` was refused in the same way.
  - `seedOwnedRows()` writes names in `LOCALES`, which holds seven catalogue locales. The project has `en`, `fi` and `sv`, and `questionInterchangeFromStoredRows` refuses every other key as `invalid_locale`.
  - I reproduced this offline: the e2e/base rows alone export cleanly.
- **Fix:**
  - The `import and export` block's `beforeEach` removes the owned rows and asserts that none are left.
  - The formula test seeds one owned draft category and question in the project's locales with the new step `seedProjectLocaleQuestion('formula')`. It then writes `=SUM(1)` with `writeQuestionNameIn`.
  - The round trips therefore run over the whole base project, which has every question type.
  - This replaces the plan's "owned question written by the hook's writer" with a question in the project's locales.
- **Commit:** `06c94f53e` (orchestrator WIP).

**2. [Rule 1 - Bug, page object] `rowFor` matched by text**
- **Found during:** `247-12-green2`, where the Nordic test failed because the category id matched 3 rows.
- **Fix:** `rowFor(externalId)` now matches the row's `data-external-id` exactly, under an inline `reason:` comment for the locator. The plan's signature was `rowFor(externalIdOrName)`.
- **Commit:** `86a20588c` (orchestrator WIP).

**3. [Naming] Message and id names that differ from the plan**
- The banner key is `adminApp.import.result.pageBanner`, as in the UI-SPEC. The plan says `import.result.banner`, which does not exist.
- The owned-id helper is `ownedExternalId`. The plan calls it `ownedId`.
- The toolbar order follows the UI-SPEC: Add category, Import, Export, Reorder. The page has no "New question" toolbar button.
- I also added `IMPORT_TEST_IDS.noChanges` (`admin-import-no-changes`), `IMPORT_TEST_IDS.cancel` and `EXPORT_TEST_IDS.download`.

**4. [Process] An orchestrator WIP commit captured the red-run revert**
- `adc9ff24a` committed the page while it was deliberately set back to its pre-wiring state for the red run, so origin briefly had the page without the buttons.
- `fb0d30020` restored it, byte-identical to `4ad42b7a4`. The handoff now lists this as an anti-pattern.
- STATE and ROADMAP are updated through `gsd-sdk`, as the orchestrator asked, rather than following the plan's "never edit".

## Open question for the verifier
A project whose stored categories or questions hold text in a locale outside the project's own locales cannot be exported, and its import cannot be checked: the whole action is refused with `refusedRows` / `invalid_locale`. Such text can be left behind by a locale removed from the instance settings, or by rows written outside the app. This plan works around it in the tests only. Whether the export should drop those keys, report them as a notice, or keep refusing is a product decision for the phase, and nothing in this plan's scope settles it.

## Known Stubs
None.

## Threat Flags
None beyond the plan's register:
- **T-247-50:** the page stays under the protected admin layout, and the actions are admin-gated.
- **T-247-51:** every row the tests write carries the owned prefix in a draft category, and afterAll asserts that none is left.
- **T-247-52:** the formula test proves the neutralised cell in the real download.

## Self-Check: PASSED
- All three created files exist: `svg/material/upload.ts`, `tests/tests/fixtures/admin/adminQuestionImport.ts` and `evidence/247-12-e2e.md`.
- Commits `4ad42b7a4`, `adc9ff24a`, `fb0d30020`, `06c94f53e`, `86a20588c` and `4cb179e29` are in `git log` and on `origin/feat/admin-content-editing`.
