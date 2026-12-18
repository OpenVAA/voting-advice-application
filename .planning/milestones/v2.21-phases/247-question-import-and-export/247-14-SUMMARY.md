---
phase: 247-question-import-and-export
plan: 14
subsystem: admin-questions-import
tags: [import, export, e2e, playwright, axe, wcag, staleness, acknowledgement]
requires:
  - phase: 247-13
    provides: "import/export block in admin-questions, csvImport/jsonImport helpers, by-external-id steps"
provides:
  - "Four E2E tests of the import's guard rails: acknowledgement, the server's answer-fit refusal, the stale commit with Check the file again, and the absent-rows sentence"
  - "Ten themed axe scans of the export dialog and the import dialog's states"
  - "steps answeredChoiceIds(questionId), bumpQuestionVersion(id, locale)"
  - "page-object unacknowledge(), absentLine(), staleBanner(), commitExpectingStale(); IMPORT_TEST_IDS.absent"
  - "Two product fixes: the acknowledgement checkbox's name (duplicate id) and the change table's header contrast"
affects: [247-16, 247-17]
tech-stack:
  added: []
  patterns:
    - "Import files built from the project's own JSON export with per-question edits (editedExport)"
key-files:
  created:
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-14-e2e.md
  modified:
    - tests/tests/specs/admin/admin-questions.spec.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/fixtures/admin/adminQuestionImport.ts
    - tests/tests/utils/adminQuestionsData.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportPreview.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportPreview.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportChangeTable.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportChangeTable.svelte.test.ts
key-decisions:
  - "The stale test's other writer writes a served locale (bumpQuestionVersion(id, 'fi')): the default Danish write would leave unserved-locale text, which refuses the commit and the recheck until D-21 lands"
  - "The import preview's section headings take the id {idPrefix}-section-{key}, so no heading shares an id with the acknowledgement checkbox"
  - "The import change table's thead takes text-base-content, as the admin kit's table does"
requirements-completed: []
duration: 95min
completed: 2026-12-16
---

# Phase 247 Plan 14: Import guard rails and dialog axe scans Summary

**The import's guard rails are proven in the browser, every dialog state passes axe in both schemes, and two accessibility defects the tests exposed are fixed.**

- **Acknowledgement:** a relabelled choice of an answered base question is listed under Needs confirmation with its answer counts. The checkbox is named by its label. Import changes stays disabled with the acknowledgement reason until the box is ticked, and again once it is unticked. The test cancels, and the base row, `updated_at` included, is unchanged.
- **Answer fit:** removing from an answered base Likert question the first choice its stored answers use (found by the new `answeredChoiceIds` step) is shown under Errors with `issues.refused_answers`, not under Needs confirmation. The commit reason counts one error row. The test cancels, and the base row's `updated_at` and `choices` are unchanged. The type is never changed.
- **Staleness:** an owned question is renamed by a JSON import, and after the check another writer changes the row. Import changes then shows the stale warning with `commit.stale {count: 1}`, and the stored row is still the other writer's. Check the file again rebuilds the preview, the commit lands, and the stored name is the file's next to the other writer's description.
- **Absent rows:** an import of one owned question states that every other stored category and question (`projectCounts` minus one) is left unchanged.
- **Scans (10):** the export dialog with CSV chosen; the import's file step; a preview with an error row, an acknowledgement row (an answered base question, never committed), a create, an update and the opened Unchanged section; the stale warning; and the result step. Each is scanned light and dark.

## Performance
- About 95 minutes, 09:30Z to 11:05Z. Most of it was E2E: about 14 minutes per held `admin-questions` run, three of them.
- 2 tasks, plus two product fixes. 4 test files and 4 product files modified (2 components, 2 unit tests).

## Task Commits
1. **Product fix, acknowledgement name:** `430679f3d` (`fix(247-14): give the import preview's section headings their own ids`).
2. **Task 1, guard rails:** `030a0354b` (`test(247-14): acknowledgement, answer fit, stale and absent rows`).
3. **Task 2, scans:** `f5d4b5711` (`test(247-14): axe scans of the import and export dialogs`).
4. **Product fix, header contrast:** `2e6dfd24a` (`fix(247-14): give the import change table's column headers full contrast`).
5. **Evidence:** `08eaa404c` (`docs(247-14): targeted E2E`).

## E2E
Every run is listed in `evidence/247-14-e2e.md`.
- **Red:**
  - `247-14-red-t1`: all four Task 1 tests failed. Three failed on their planted errors. The acknowledgement test failed first on the empty accessible name (deviation 1).
  - `247-14-red-ack`: after the fix, the acknowledgement test failed on its planted wrong reason.
  - `247-14-red-scans`: all ten scans failed on a deliberately wrong `contentTestId`, after their reach and its proof had passed.
- **Green:**
  - `247-14-t1` (`$HOLD`, exit 0): `admin-questions` 79/79.
  - `247-14-green` (`$HOLD`, exit 1): 88/89. The light stale scan found the change-table contrast defect (deviation 2).
  - **`247-14-green2`** (`$HOLD`, exit 0, no void marker, applied versions OK): **`admin-questions` 89/89**, 0 failed, 0 did not run. Run total 91/91.
- **Delta:** **+14** against 247-13 (75), as expected (+4 tests, +10 scans). **+23** against `246-full` (66, the recorded figure).
- **Pins:** `project-pins.mjs ... --baseline tests/e2e-runs/247-13-green` exits 0: 14 titles ADDED, none removed. `--baseline tests/e2e-runs/246-full` exits 2, because that directory is absent from this container.
- **New titles:**
  - `import and export › import: a semantic change to an answered question needs one acknowledgement`
  - `import and export › import: removing a choice that stored answers use is refused before the commit`
  - `import and export › import: a row changed by another writer after the check makes the commit stale`
  - `import and export › import: the summary states that rows absent from the file are left unchanged`
  - `import and export › axe accessibility scan — admin-questions-{export-dialog, import-choose, import-preview, import-stale, import-result}`, each with its `(dark)` twin

## Gates (exit codes)
| Gate | Exit |
|------|------|
| tests eslint on the four test files | 0 |
| tests prettier --check | 0 |
| `npx tsc -p tests --noEmit` | 0 |
| frontend vitest `src/lib/admin/questions/import/` | 0 (363 tests) |
| frontend eslint + prettier on the 4 product files | 0 |
| `yarn assert:comment-hygiene` | 0 |
| staged-path guard on every commit | prints nothing |
| `command grep -c "declareLightAndDarkScans("` in the spec | 19 (≥ 5) |
| `command grep -n "'text'"` over the answer-fit test's body | prints nothing |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug, WCAG 4.1.2] The acknowledgement checkbox had no accessible name**
- **Found during:** Task 1, red run `247-14-red-t1`.
- **Issue:** `ImportPreview` gave the Needs confirmation section heading the id `{idPrefix}-acknowledge`, which is also the checkbox's id. The checkbox's `<label for>` resolved to the heading, so the checkbox had an empty accessible name. The axe gate does not catch this, because the checkbox is also wrapped in its label.
- **Fix:** section headings use `{idPrefix}-section-{key}`. A new unit test asserts that no id is used twice and that the checkbox's label is its own. It was seen red (`["p-acknowledge"]`) before the fix.
- **Files:** `ImportPreview.svelte`, `ImportPreview.svelte.test.ts`. **Commit:** `430679f3d`.

**2. [Rule 1 - Bug, WCAG 1.4.3] The change table's column headers failed AA contrast in the light theme**
- **Found during:** Task 2, targeted run `247-14-green`, in the light stale scan.
- **Issue:** DaisyUI dims `thead` to 60% of the text colour, which gives `#858585` on white (3.69:1).
- **Fix:** `<thead class="text-base-content">`, as the admin kit's `AdminTable` does. A unit test pins the class and was seen red first. The preview scan had passed because there the table sits below the fold of the scrolling region.
- **Files:** `ImportChangeTable.svelte`, `ImportChangeTable.svelte.test.ts`. **Commit:** `2e6dfd24a`.

**3. [Rule 1 - Bug, test] The preview section kind `confirm` named no section**
- **Issue:** the markup's section test id is `admin-import-section-acknowledge`, but `ImportSectionKind` said `confirm`. So `expectNoChanges`' "no confirm section" check could never fail.
- **Fix:** the kind is `acknowledge` in `adminQuestionsData.ts` and in `expectNoChanges`. **Commit:** `030a0354b`.

**4. [Rule 3 - Blocking] The stale test's other writer writes a served locale**
- **Issue:** `bumpQuestionVersion` wrote `info.da`. `da` is not a project locale, so after the write the commit and the recheck would answer `refusedRows`, not stale and a fresh preview. This is the pre-D-21 behaviour.
- **Fix:** `bumpQuestionVersion(id, locale = 'da')`. The stale test and the stale scan pass `'fi'`, and every existing caller keeps Danish. **Commit:** `030a0354b`.

**5. [Process] Push without `git pull --rebase` while the tree held the hold's evidence line**
- The hold script appends to the tracked `evidence/247-applied-versions.txt`. With that file modified, `git pull --rebase` refuses to run, and stashing is banned. Before each such push I ran `git fetch` and `git rev-list --count HEAD..origin/...` (0 every time) and then pushed fast-forward. The evidence line was committed with `docs(247-14): targeted E2E`.

**6. [Naming] Plan names that differ from the code**
- The section the plan calls "Needs confirmation" is the kind `acknowledge`.
- `answeredChoiceIds` returns the distinct ids sorted, and the test removes `used[0]`. The answered question is `baseAnsweredQuestionOfType('singleChoiceOrdinal')`, asserted to have at least 3 choices.
- `issues.refused_answers` takes no parameters, so it is read with `messageOf`, not `selectedMessageOf`.

**7. [Process] Baseline directory**
- `tests/e2e-runs/246-full` is absent from this container, so the pins compare against `247-13-green`, as the orchestrator directed.

### Working tree
- Two untracked, container-generated directories, `docs/.svelte-kit/` and `frontend/`, were present at the start and left untouched, as in 247-13.

## Known Stubs
None.

## Threat Flags
None beyond the register:
- **T-247-55:** the acknowledgement test, the answer-fit test and the preview scan never press Import changes on a base row. The two tests assert the base row's `updated_at` (and its whole row or its `choices`) unchanged.
- **T-247-56:** the stale test asserts the stored row equals the other writer's row after the refusal, before the recheck.

## Self-Check: PASSED
- `evidence/247-14-e2e.md` and this SUMMARY exist.
- Commits `430679f3d`, `030a0354b`, `f5d4b5711`, `2e6dfd24a` and `08eaa404c` are on `origin/feat/admin-content-editing`.
