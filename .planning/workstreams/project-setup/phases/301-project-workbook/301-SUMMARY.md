# Phase 301: Project Workbook — summary

**Status:** built and pushed, 2026-12-26; awaits the operator's review. No pull request, nothing deployed, no migration.

## What there is

- **Whole project** (`/admin/project-file`) exports an Excel workbook by default, and imports it: a `guide` sheet and a sheet per collection, with the columns the project needs or, on request, all of them. The wizard's end links to it.
- In the workbook: drop-down lists for fixed values and for rows of other sheets, limits on dates and numbers, a warning for a repeated external id, an input message per column, highlighted cells that are still missing, and in an answer column the question and its choices.
- The import joins the sheets and goes through the same planner, preview, server check and commit as every other import. Errors name the sheet, the row and the column.
- A constituency names its groups in a column of its own (R5, added on the operator's review); the groups sheet has no list of constituencies.
- New in the formats: list cells such as `a, b` (also in CSV), and choices declared by their columns on a workbook's sheet.

## Checks

- Unit tests of `app-shared`, `dev-seed` and the frontend (22,265 passed, 56 skipped), type check, `yarn lint:check` and formatting pass.
- Throwaway browser run on a local database: wizard, export, a filled workbook with a wrong constituency refused with its sheet, row and column and nothing written, the corrected one imported, answers filled in a second export, an unchanged export imported as nothing to change, the same with 395 rows of seed data in both forms of the workbook and in JSON, and a voter's way from the first page to ranked results. axe (WCAG A and AA) on the dialogs, light and dark, at phone width: no violations.
- The workbook opens in LibreOffice and openpyxl with its lists and highlights. It has not been opened in Microsoft Excel.
- `admin-project-setup.spec.ts` chooses JSON for its project file, since the workbook is now the default; the spec itself was not run, nor the full E2E suite, by the policy for a phase.

## Known limits

- Questions that are still drafts have no answer column, because answers to them cannot be imported: the answers are filled in on a second export.
- A pasted value passes by the spreadsheet's checks; the import checks everything again.
- The texts other than English need a native reader.
