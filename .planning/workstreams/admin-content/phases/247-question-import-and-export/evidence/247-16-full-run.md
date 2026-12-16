# 247-16 — Phase full run `247-full` and verdict

## Run

- Run directory: `tests/e2e-runs/247-full`, through `bash $P247/scripts/e2e-hold.sh 247-full` (the complete default suite; `--no-db-reset --no-watch` inside one hold of the stack lock; `E2E_SLOW_HOST=1`, 3 workers).
- Hold: `yarn db:reset` exit 0; applied-version line `2026-12-16T12:46:20Z HEAD=805200a9b run=247-full applied=00001…00039 verdict=OK` appended to `247-applied-versions.txt`.
- HEAD `805200a9b` (the Task 1 expectation commit, pushed before the run). Run started 12:46:20Z, Playwright ended after 1.5 h, shared-stack restore ended 14:18:10Z with `restore: ok`. Nothing under `apps/`, `packages/` or `tests/` was edited while it ran.
- Wrapper exit **0**, hold exit 0; preflight 0 failures, 1 success. **Not void**: no `VOID-host-suspend.txt`.
- `summary.json` counts: total 1140, **passed 1140**, failed 0, flaky 0, skipped 0, did not run 0; 140 projects (the same 140 as `247-16-expected.json`, none extra, none missing).

## What it was compared against

- **Counts:** `247-16-expected.json` (committed in `805200a9b` before the run), generated from the `246-full` per-project totals and every recorded 247 delta (`247-16-gates.md` § Expectation). `tests/e2e-runs/246-full` is **not present in this container**, so the per-project `246-full` figures come from `246-18-expected.json`, which the green `246-full` run matched project for project (1114), and which equals the per-project list `247-baseline.md` generated from `246-full`'s `summary.json`.
- **Title pins for `admin-questions`:** against the latest targeted runs present, `tests/e2e-runs/247-15-green` (92) and `tests/e2e-runs/247-13-green` (75). The 247-12 and 247-13 titles are tied to `246-full` through their recorded evidence (`247-12-e2e.md`: `project-pins` against `246-full` exit 0, +4, none removed, made when `246-full` was present; `247-13-e2e.md` against the recorded figures).
- **Title pins for every other project:** no per-title baseline is present here. Each of the 139 other projects has `passed` = `total` = its `246-full` count; the phase changed no spec, fixture, route or helper of any other project (every 247 targeted-run record names `admin-questions` only).
- `project-pins.mjs … --baseline tests/e2e-runs/246-full` exits 2 here (`246-full is not a directory`), as recorded in 247-13, -14, -15 and -17.

## Verdict

- `counts.passed` 1140 = `Expected: 1140`; 0 failed, 0 did not run, 0 flaky.
- Every one of the 140 projects in `247-16-expected.json` has `passed` = `total` = its expected value (0 mismatches, checked with `node -e`).
- `node $P247/scripts/project-pins.mjs tests/e2e-runs/247-full admin-questions --baseline tests/e2e-runs/247-15-green`: **exit 0**, `verdict: OK`, delta +0, 0 ADDED, **0 REMOVED**.
- `… --baseline tests/e2e-runs/247-13-green`: **exit 0**, `verdict: OK`, delta +17, **0 REMOVED**, ADDED exactly the 247-14 (14), 247-17 (2) and 247-15 (1) titles.
- In `247-full`, `admin-questions` holds 92 tests: 66 outside the `import and export` group (= `246-full`'s 66) and **26** inside it, which are exactly the union of the titles the `247-*-e2e.md` files list (4 + 5 + 14 + 2 + 1).

**Phase 247 is proven by one complete green full run: 1140 = 246-full 1114 + 26.**

### Per project against `246-full` (every project whose count moved)

| Project | 246-full | Expected | 247-full passed / total | Delta |
|---|---|---|---|---|
| admin-questions | 66 | 92 | 92 / 92 | +26 |

Every other project (139, among them `admin-a11y-scan` 18) equals its `246-full` count, all passed.

### ADDED titles (all in `admin-questions`, group `the Admin App's question list › import and export`)

- 247-12: `import: a project exported as JSON imports back with no changes`; `import: a project exported as CSV with each Columns setting imports back with no changes`; `import: a CSV a Nordic spreadsheet saved, with semicolons, decimal commas and a byte-order mark, reads with its numbers parsed`; `import: a name that reads as a formula is exported neutralised and imports back unchanged`
- 247-13: `import: an import edits, clears with the token and leaves an empty cell stored`; `import: an invalid row is listed under Errors and blocks the commit`; `import: a question naming a missing category creates it as a draft`; `import: new rows are drafts unless the file publishes a ready one; an unready publish is an error; updated rows keep their status`; `import: sort_order cells are written as given and new rows without one go last`
- 247-14: `import: a semantic change to an answered question needs one acknowledgement`; `import: removing a choice that stored answers use is refused before the commit`; `import: a row changed by another writer after the check makes the commit stale`; `import: the summary states that rows absent from the file are left unchanged`; `axe accessibility scan — admin-questions-export-dialog`, `-import-choose`, `-import-preview`, `-import-stale`, `-import-result`, each with its `(dark)` twin
- 247-17: `import: a project with stored text in a language it does not serve exports without it and imports back with no changes`; `import: a commit keeps the stored text in a language the project does not serve`
- 247-15: `import: a project exported as XLSX, the default format, imports back with no changes`

### REMOVED titles

None.

## Requirements

- **IO-02** (round trip, every format): E2E `import: a project exported as JSON …` and `… as CSV with each Columns setting …` (247-12), `… as XLSX, the default format …` (247-15); dotted-path round trip in `questionInterchangeTable.test.ts` / `questionInterchangePaths.test.ts` (247-03); `xlsx.test.ts`, `writeExportFile.test.ts`, `readImportFile.test.ts` (247-09/15).
- **IO-03** (table rules: escape, clear token, Nordic files): `questionInterchangeTable.test.ts`, `questionInterchangeClear.test.ts`, `csv` tests (247-02); E2E `import: a CSV a Nordic spreadsheet saved …` and `import: a name that reads as a formula …` (247-12).
- **IO-04** (merge onto stored rows): `mergeItem.test.ts`, `fieldChanges.test.ts` (247-05), `toEditorRow.test.ts` (247-06); E2E `import: an import edits, clears with the token and leaves an empty cell stored` (247-13).
- **IO-05** (planner, auto-created draft categories): `planQuestionImport.test.ts`, `planPolicy.test.ts` (247-06), `closestExternalId.test.ts` (247-05); E2E `import: a question naming a missing category creates it as a draft` (247-13).
- **IO-06** (preview UI, accessible): `ImportSummary`/`ImportRow`/`ImportChangeTable`/`ImportPreview`/`ImportDialog`/`ExportDialog` `.svelte.test.ts` with `expectNoAxeViolations` (247-10/11); E2E `import: an invalid row is listed under Errors and blocks the commit` (247-13); the ten `admin-questions-*` axe scans (247-14).
- **IO-07** (server check and one-transaction commit): pgTAP `84-admin-import-questions.test.sql` (247-07; 4148 tests PASS in this plan's gate); `importActions.server.test.ts` (247-08); E2E `… makes the commit stale` and `removing a choice that stored answers use is refused …` (247-14).
- **IO-08** (XLSX, lazily loaded, no voter cost): E2E XLSX round trip and `xlsx.test.ts` (247-15); `247-15-packages.md`; this plan's bundle record (`247-16-gates.md` § Bundle: no import/export or XLSX marker in any voter chunk).

## Decisions

- **D-01** (updated row keeps its status): `planPolicy.test.ts` (247-06); E2E `import: new rows are drafts unless … updated rows keep their status` (247-13).
- **D-02** (new question draft unless `false` and ready): `planPolicy.test.ts` (247-06); same E2E (247-13, "an unready publish is an error").
- **D-03** (new category, same rule): `planPolicy.test.ts`, `planQuestionImport.test.ts` (247-06); E2E `… creates it as a draft` and the drafts/publish test (247-13).
- **D-04** (`sort_order` honoured, new rows last): `planQuestionImport.test.ts` (247-06); E2E `import: sort_order cells are written as given and new rows without one go last` (247-13).
- **D-05** (explicit clear token only): `questionInterchangeClear.test.ts` (247-02), `parseQuestionImport.test.ts` (247-04), `mergeItem.test.ts` (247-05); E2E `import: an import edits, clears with the token …` (247-13).
- **D-06** (a notice for every detectable pitfall): `parseQuestionImport.test.ts` (247-04), `planQuestionImport.test.ts` (247-06), `importMessages.test.ts` and `ImportRow.svelte.test.ts` (247-09/10), `unservedText.test.ts` (247-17).
- **D-07** (one acknowledgement for a semantic change): `planQuestionImport.test.ts` (247-06), `ImportPreview.svelte.test.ts` (247-10); E2E `import: a semantic change to an answered question needs one acknowledgement` (247-14).
- **D-08** (server check before Commit): `importActions.server.test.ts` (247-08), `importSession.svelte.test.ts` (247-11); E2E `import: an invalid row is listed under Errors and blocks the commit` (247-13).
- **D-09** (a dialog on the questions list): `ImportDialog.svelte.test.ts` (247-11), `page.svelte.test.ts` (247-12); every 247-12 … 247-15 E2E opens it from `/admin/questions`.
- **D-10** (summary, then grouped rows): `ImportSummary.svelte.test.ts`, `ImportPreview.svelte.test.ts` (247-10); E2E scan `admin-questions-import-preview` (247-14).
- **D-11** ("did you mean" is information only): `closestExternalId.test.ts` (247-05), `planQuestionImport.test.ts` (247-06); E2E `import: a question naming a missing category creates it as a draft` (247-13).
- **D-12** (stale: refuse and rebuild): pgTAP `84-admin-import-questions.test.sql` (247-07), `importActions.server.test.ts` (247-08); E2E `import: a row changed by another writer after the check makes the commit stale` and scan `admin-questions-import-stale` (247-14).
- **D-13** (one transaction): pgTAP `84-admin-import-questions.test.sql` (247-07); `importActions.server.test.ts` (247-08); E2E `… removing a choice … is refused before the commit` (247-14, nothing written).
- **D-14** (export is the whole project): `importActions.server.test.ts` (247-08), `ExportDialog.svelte.test.ts` (247-11); E2E JSON round trip (247-12).
- **D-15** (a column per served locale in CSV/XLSX): `questionInterchangeTable.test.ts` (247-03), `writeExportFile.test.ts` (247-09), `xlsx.test.ts` (247-15); E2E CSV and XLSX round trips (247-12/15).
- **D-16** (absent rows untouched): `planQuestionImport.test.ts` (247-06), `ImportSummary.svelte.test.ts` (247-10); E2E `import: the summary states that rows absent from the file are left unchanged` (247-14).
- **D-17** (notice when images are left out): `importActions.server.test.ts` (247-08), `ExportDialog.svelte.test.ts` (247-11).
- **D-18** (dotted-path columns, Columns setting): `questionInterchangePaths.test.ts`, `questionInterchangeTable.test.ts` (247-03), `ExportDialog.svelte.test.ts` (247-11); E2E `… as CSV with each Columns setting imports back with no changes` (247-12).
- **D-19** (read-only fits check): pgTAP `84-admin-import-questions.test.sql` fits-check cases (247-07); `importActions.server.test.ts` (247-08); E2E `import: removing a choice that stored answers use is refused before the commit` (247-14).
- **D-20** (raise the server body limit, no UI guard): the 247-01 infra change and its record (`BODY_SIZE_LIMIT = "16M"` in the task environment, both tfvars, the tftest; the startup task-list and docs-reference vitest specs, in this plan's `yarn test:unit`); `terraform test` not runnable here (not installed), and no 247 E2E imports a file above 512 KB (the E2E suite runs against the Vite dev server, which does not read `BODY_SIZE_LIMIT`) — so the proof is the gate record in `247-16-gates.md` § D-20 infra check.
- **D-21** (drop unserved-locale text, with a notice): `unservedText.test.ts` (247-17); E2E `import: a project with stored text in a language it does not serve exports without it and imports back with no changes` and `import: a commit keeps the stored text in a language the project does not serve` (247-17).
