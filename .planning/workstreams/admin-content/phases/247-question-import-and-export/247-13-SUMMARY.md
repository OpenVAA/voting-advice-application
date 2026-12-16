---
phase: 247-question-import-and-export
plan: 13
subsystem: admin-questions-import
tags: [import, e2e, playwright, merge, status, ordering]
requires:
  - phase: 247-12
    provides: "adminQuestionImport page object, import/export block in admin-questions"
provides:
  - "Five E2E tests of the import's merge/clear, parse-error, auto-category, status and ordering rules, each asserted on the stored rows"
  - "steps writeQuestionInfo(id, info), questionByExternalId(externalId), categoryByExternalId(externalId)"
  - "IMPORT_TEST_IDS.fileLine / error / changes"
affects: [247-14, 247-16]
tech-stack:
  added: []
  patterns:
    - "Import files built in the test as CSV/JSON Buffers (csvImport, jsonImport helpers)"
key-files:
  created:
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-13-e2e.md
  modified:
    - tests/tests/specs/admin/admin-questions.spec.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/utils/adminQuestionsData.ts
key-decisions:
  - "The invalid-row test asserts the UI-SPEC I2 behaviour: a file with a parse error is previewed with its Errors only and the serverCheckPending line, with no Create section. The 'other rows still preview' truth is proven with a planner-level error instead: the status test's not_ready row is under Errors while the valid row of the same file is under Create"
requirements-completed: []
duration: 110min
completed: 2026-12-16
---

# Phase 247 Plan 13: Import merge, error, auto-category, status and ordering E2E Summary

**Five new `admin-questions` browser tests import real files and assert the stored rows after each commit:**
- An edit is written. A `#CLEAR` removes `info.en`. An empty `info.fi` keeps the stored value and shows the emptyOverStored notice.
- A parse error is listed under Errors with its row and column, and nothing is written.
- A missing category is created as a draft that holds the question, and the closest owned id is named only as information.
- An unready `draft: false` row is a blocking `not_ready` error. In a second file, a new row with no draft cell arrives as a draft, a ready `draft: false` row publishes inside a draft category, and an updated row keeps its status with `draftIgnored`.
- A given `sort_order` is written as given, and a new row with an empty one goes last in its category.

## Performance
- About 110 minutes, from 08:00Z to 09:50Z. Most of it was E2E runs: about 12.5 minutes per held `admin-questions` run.
- 2 tasks, 3 test files modified, plus the evidence file.

## Task Commits
1. **Task 1, merge and clear, errors, auto categories:** `cfedfaffd` (`test(247-13): import merge, clear, errors and auto category`).
2. **Task 2, status and ordering rules:** `e5940922c` (`test(247-13): import status and ordering rules`).
3. **Evidence:** `d99469aaa` (`docs(247-13): targeted E2E`).

## What was built
- **Spec helpers:**
  - `csvImport(name, header, rows)` and `jsonImport(name, questions)` build the files in the test.
  - `atColumn` gives the `issue.atColumn` location prefix.
  - `fieldInLanguage` gives `changes.fieldLocale` with the locale's name from `staticSettings`.
  - `inEnglishSentence` lowers a label as it reads inside an English sentence.
  - Every page-text assertion goes through `messageOf`, `fillMessage`, `selectedMessageOf` or a stored value. The `toHaveText('[A-Z]` grep over the block prints nothing.
- **Fixture steps (with module-doc lines):**
  - `writeQuestionInfo(id, info)` writes and asserts.
  - `questionByExternalId(externalId)` and `categoryByExternalId(externalId)` answer the stored row or `undefined`.
- **Test ids:** `IMPORT_TEST_IDS.fileLine`, `.error` and `.changes`, which the markup already carried.
- **Seeded rows:** every test seeds its rows with `seedProjectLocaleQuestion`, in an owned draft category named only in the project's locales. This keeps the 247-12 workaround for the unserved-locale refusal. Every file names only `test-e2e-admin-questions-` ids. The auto-created category carries the prefix too, so `removeOwnedRows` removes it.

## E2E
Every run is listed in `evidence/247-13-e2e.md`.
- **Red, `247-13-red` (`$HOLD`, exit 1):**
  - The run had 70 passed and 5 failed.
  - Each new test failed on its deliberately wrong expectation:
    - the cleared `info.en` was expected to be kept;
    - the valid row of the invalid file was expected to be written;
    - the auto category was expected to have `draft: false`;
    - the status test's first import expected the wrong section (the unready row under Create);
    - `sort_order` was expected to be 6.
- **Red, `247-13-red-status2` (grep run, exit 1):** the status test's second import failed on a wrong stored `draft`. Its first import passed.
- **Green:**
  - `247-13-t1` (exit 0): `admin-questions` 73/73.
  - **`247-13-green`** (exit 0, no void marker): `admin-questions` **75/75**, with 0 failed and 0 did not run. The run total was 77/77.
- **Delta:** **+5** against 247-12 (70) and +9 against `246-full` (66). Both baselines are the counts recorded in `evidence/247-12-e2e.md`, because those run directories are not in this container.
- **Pins:**
  - `project-pins.mjs ... --baseline tests/e2e-runs/246-full` exits 2, because the baseline directory is absent.
  - Against `247-13-t1` it exits 0: delta +2, two titles ADDED, none removed.
- **New titles:**
  - `import and export › import: an import edits, clears with the token and leaves an empty cell stored`
  - `import and export › import: an invalid row is listed under Errors and blocks the commit`
  - `import and export › import: a question naming a missing category creates it as a draft`
  - `import and export › import: new rows are drafts unless the file publishes a ready one; an unready publish is an error; updated rows keep their status`
  - `import and export › import: sort_order cells are written as given and new rows without one go last`
- **Restore:** the owned-row afterAll assertion and the base sort-order restore both passed in every green run.

## Gates (exit codes)
| Gate | Exit |
|------|------|
| tests eslint on the three files | 0 |
| tests prettier --check on the three files | 0 |
| `npx tsc -p tests --noEmit` | 0 |
| `yarn assert:comment-hygiene` | 0 |
| staged-path guard on both test commits | prints nothing |
| `command grep -n "not_ready"` in the spec | one line, the Errors-row assertion |

## Deviations from Plan

**1. [Plan vs UI-SPEC] A parse error does not preview the other rows under Create**
- **The plan:** Task 2 of the invalid-row test says "the other row is under Create".
- **What the product does:** the product, by UI-SPEC I2 and the 247-11 `importSession`, skips the server check when the browser parse has errors. The preview then lists only the error rows, with the `summary.serverCheckPending` line.
- **What the test asserts:** the bogus-type row under Errors, with `row 2` and `Column type: …invalid_value`. It also asserts that the file line equals `fileLine` (`file.readCsv`, 2 rows), that there is no Create section, that the serverCheckPending text is shown, that the commit reason equals `reasonErrors {count: 1}`, and that nothing was written.
- **How the truth is still proven:** the status test's first import gives a planner-level error (`not_ready`) under Errors, with the valid row of the same file under Create.
- No product file changed.

**2. [Rule 3 - Blocking, environment] `.env` key names**
- **Issue:** `openvaa-stack-up` fills only the legacy key variables. `SUPABASE_SECRET_KEY` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY` stayed as placeholders, so the wrapper's Storage readiness poll failed (exit 4).
- **Fix:** I filled both variables in the git-ignored `.env` from `supabase status -o env`. No tracked file changed.
- **Note for the operator:** the cloud helper script needs the same fix for this branch.

**3. [Naming] Plan names that differ from the code**
- `ownedExternalId` instead of `ownedId`.
- The updated row's status is asserted through a new `questionByExternalId` step, together with `readQuestion` by id. "readQuestion on both external ids" needed a by-external-id read.
- The merge test's change table has two changed rows, `name.en` and `info.en` (cleared). The plan's "three changes" counts the empty `info.fi`, which is a notice, not a change.

**4. [Process] Working tree at start**
- The tree held two untracked, container-generated directories, `docs/.svelte-kit/` and `frontend/.svelte-kit/`, which are stale old-layout SvelteKit output. I left them untouched and did not commit them.

## Known Stubs
None.

## Threat Flags
None beyond the register:
- **T-247-53:** the only published question, `status-published`, sits in the owned draft category `status-category`, and the test asserts that the category is still a draft.
- **T-247-54:** every commit test asserts stored state through the worker steps.

## Self-Check: PASSED
- `evidence/247-13-e2e.md` exists.
- Commits `cfedfaffd`, `e5940922c` and `d99469aaa` are on `origin/feat/admin-content-editing`.
