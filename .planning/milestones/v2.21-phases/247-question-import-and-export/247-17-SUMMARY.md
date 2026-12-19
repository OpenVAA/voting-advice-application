---
phase: 247-question-import-and-export
plan: 17
subsystem: admin-questions-import
tags: [import, export, locales, i18n, e2e, playwright]
requires:
  - phase: 247-14
    provides: "import/export E2E block, the guard-rail tests and the 247-14-green2 baseline"
provides:
  - "questionInterchangeFromStoredRows option unservedLocales: 'refuse' | 'drop' and the unservedLocales list on its success result"
  - "unservedText.ts: storedUnservedText and withStoredUnservedText (the commit writes stored unserved-locale text back)"
  - "notice code storedUnservedLocales (file-level) and the Export dialog banner admin-export-unserved-locales"
  - "exported languageList(codes, ctx), naming a non-project locale with Intl.DisplayNames"
  - "Two E2E tests over an owned question with stored Danish text; export step unservedNotice()"
affects: [247-15, 247-16]
tech-stack:
  added: []
  patterns:
    - "Opt-in lossy read of stored rows (drop) paired with a restore of the dropped keys at write time"
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/import/unservedText.ts
    - apps/frontend/src/lib/admin/questions/import/unservedText.test.ts
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-17-e2e.md
  modified:
    - packages/app-shared/src/data/interchange/fromStoredRows.ts
    - packages/app-shared/src/data/interchange/fromStoredRows.test.ts
    - apps/frontend/src/lib/admin/questions/import/importPlan.type.ts
    - apps/frontend/src/lib/admin/questions/import/planQuestionImport.ts
    - apps/frontend/src/lib/admin/questions/import/planQuestionImport.test.ts
    - apps/frontend/src/lib/admin/questions/import/importMessages.ts
    - apps/frontend/src/lib/admin/questions/import/importMessages.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/importActions.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/importActions.server.test.ts
    - apps/frontend/src/lib/admin/questions/import/components/ExportDialog.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ExportDialog.type.ts
    - apps/frontend/src/lib/admin/questions/import/components/ExportDialog.svelte.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.import.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/fixtures/admin/adminQuestionImport.ts
    - tests/tests/utils/adminQuestionsData.ts
key-decisions:
  - "Dropping unserved-locale text from stored rows is opt-in (unservedLocales: 'drop'); the default stays 'refuse' for every other caller"
  - "A locale outside the project's locales is named with Intl.DisplayNames in the UI locale, falling back to the code; this names unserved locales in both import notices and the Export banner"
  - "A plain-string choice label is kept as it is on read; at commit, a merged plain-string label whose stored choice had unserved keys becomes { [defaultLocale]: label, ...unserved }; a label left with no served key stays {}"
  - "The commit restores stored unserved-locale keys only from the rows read in the same request, never from the posted body"
requirements-completed: [IO-02, IO-04, IO-06]
duration: 75min
completed: 2026-12-16
---

# Phase 247 Plan 17: Unserved-locale text in export and import Summary

**Stored question and category text in a locale the project does not serve no longer refuses the export or the import check: both leave it out and name the languages, and a commit writes that stored text back so an import never clears it.**

- **Read:** `questionInterchangeFromStoredRows({ ..., unservedLocales: 'drop' })` removes every key outside the served locales from `name`, `short_name`, `info` and choice-label objects, drops a value left empty (a choice label stays `{}`), and reports the removed locales, unique and sorted, as `unservedLocales`. Other refusals (`missing_external_id`, `unresolved_reference`, format issues) are unchanged.
- **Export:** `exportQuestions` answers `{ type: 'exported', ..., unservedLocales }`; the Export dialog shows a static info banner (`admin-export-unserved-locales`, `export.unservedLocales { languages }`) under the images banner before Download.
- **Check:** the snapshot carries `unservedLocales`; the planner adds one file-level `storedUnservedLocales` notice, which `ImportPreview` renders through its existing file-notice list. An exported file re-imports as no changes.
- **Commit:** `commitImport` sends `withStoredUnservedText(plan.commit.items, read.unservedText, LOCALES[0])`: every localized value an update replaces gets the stored unserved keys back, a value cleared whole keeps them, and each choice label gets its stored choice's keys by `String(id)`. Creates and values the item does not send are untouched.

## Performance

- Duration: about 75 min (including a 15.7 min targeted run)
- Tasks: 3; files: 31 created or modified

## Task Commits

| Task | Commit | Message |
|---|---|---|
| 1 | `6f0c89a85` | feat(247-17): drop unserved-locale text from stored rows and keep it at commit |
| 2 | `25d22cc23` | feat(247-17): export and check leave out unserved-locale text with a notice |
| 3 | `d6e28e0ad` | test(247-17): export and import with stored unserved-locale text |
| 3 | `c18807597` | docs(247-17): targeted E2E |

## Unit tests (red, then green)

| Command | Red | Green |
|---|---|---|
| `cd packages/app-shared && npx vitest run src/data/interchange/fromStoredRows` | `Tests 4 failed \| 10 passed (14)` (the `'drop'` cases; the default-refuse and `missing_external_id`-under-drop cases already held) | `Tests 14 passed (14)` |
| `cd apps/frontend && npx vitest run src/lib/admin/questions/import/unservedText src/lib/admin/questions/import/planQuestionImport` | unservedText: `Failed to resolve import "./unservedText"`; planQuestionImport: `Tests 1 failed \| 13 passed (14)` | `Tests 20 passed (20)` |
| `cd apps/frontend && npx vitest run "src/routes/admin/(protected)/questions/importActions.server.test.ts"` | `Tests 4 failed \| 44 passed (48)` (the export answered 422 `refusedRows`; no `unservedLocales`) | `Tests 48 passed (48)` |
| `cd apps/frontend && npx vitest run src/lib/admin/questions/import/importMessages` | `Tests 2 failed \| 169 passed (171)` | `Tests 171 passed (171)` |
| `cd apps/frontend && npx vitest run src/lib/admin/questions/import/components/ExportDialog` | `Tests 1 failed \| 11 passed (12)` | `Tests 12 passed (12)` |

Whole suites at the end: app-shared `src/data/interchange` 368 passed; frontend `src/lib/admin/questions/import` + `src/routes/admin/(protected)/questions` 27 files, 619 passed.

The negative bullets (default/`'refuse'` still refuses; `missing_external_id` still refuses under `'drop'`; no banner/notice for `[]` or absent) passed on first run because they assert behaviour that already existed; each is paired with a positive bullet that was red.

## E2E

See `evidence/247-17-e2e.md`.

- Red: `tests/e2e-runs/247-17-red` (exit 1): test 1 with the exported name expected to contain `da` (received the served-locale name alone); test 2 with `info` expected `{}` (received `{ "da": "Gemt beskrivelse" }`).
- Green: `tests/e2e-runs/247-17-green` via `$HOLD`, exit 0, admin-questions **91/91**, run total 93/93, no void marker, applied versions `verdict=OK`.
- Delta: **+2** against `247-14-green2` (89); +25 against `246-full` (66) by arithmetic. `project-pins.mjs ... --baseline tests/e2e-runs/247-14-green2` exit 0.
- New titles:
  - `import and export › import: a project with stored text in a language it does not serve exports without it and imports back with no changes`
  - `import and export › import: a commit keeps the stored text in a language the project does not serve`
- **247-16 must add admin-questions +2 (247-17) to its expected full-run counts and trace D-21 to these two tests.**

## Gates (exit codes)

- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings (after each task)
- `yarn assert:i18n-catalog-namespaces`, `yarn assert:admin-kit-markup`, `yarn assert:comment-hygiene`, `yarn assert:unit-coverage`: 0
- `npx tsc -p tests --noEmit`: 0; eslint and prettier clean on all touched files
- Staged-path guard printed nothing on every commit

## Decisions Made (discretion)

- Opt-in `'drop'` option with `'refuse'` the default, so `storedSnapshot.ts` and any other caller are unchanged.
- `Intl.DisplayNames` naming in `languageName` (project names first, then the UI-locale name, then the code), so `da` reads "Danish" in both import notices and the Export banner; `languageList` is now exported (TSDoc) for the Export dialog.
- Plain-string label rule as listed in the frontmatter.

## Messages needing native review

Two keys in `adminApp.import.json`: `export.unservedLocales` and `notices.storedUnservedLocales`. `en` is final; `fi`, `sv`, `da`, `et`, `fr`, `lb` are drafts and need native review.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Message keys added in Task 1 instead of Task 2**
- **Found during:** Task 1, step 4 (`frontend check`).
- **Issue:** adding `storedUnservedLocales` to `IMPORT_NOTICE_CODES` made the exhaustive notice table in `importMessages.ts` fail, and its template-literal key `adminApp.import.notices.${code}` failed against `TranslationKey` until the catalogue key existed.
- **Fix:** Task 1 added the param entry (as the plan allows) and also both message keys in seven locales plus the regenerated `translationKey.ts`, so Task 1's commit type-checks. Task 2 kept the naming change, its tests and the banner.
- **Commit:** `6f0c89a85`.

**2. [Rule 1 - Test typing] `Intl.DisplayNames.of` answers `string | undefined`**
- The E2E tests use `... .of('da') ?? 'da'` so `fillMessage` type-checks; the value in Chromium is "Danish".

No product defect was found by the browser tests.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register: T-247-61 (restore on commit, unit and E2E tested), T-247-62 (restore reads only stored rows; patch parse unchanged), T-247-63 (both notices), T-247-64 (only owned rows in owned draft categories got Danish text).

## Notes for later plans

- 247-14's stale test and stale scan still pass `'fi'` to `bumpQuestionVersion`; the default `'da'` would now work too. Left as is.
- 247-15 edits `ExportDialog.svelte` and the E2E files after this plan and builds on these changes.

## Self-Check: PASSED
