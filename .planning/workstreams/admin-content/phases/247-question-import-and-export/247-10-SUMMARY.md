---
phase: 247-question-import-and-export
plan: 10
subsystem: admin-questions-import
tags: [import, preview, svelte5, a11y, components]
requires:
  - phase: 247-06
    provides: "ImportPlan, ImportPlanRow, ImportIssue, ImportNotice, FieldChange"
  - phase: 247-09
    provides: "issueMessage, noticeMessage, changeLabel, ImportMessageContext"
provides:
  - "ImportSummary.svelte: the preview's summary band (UI-SPEC I4)"
  - "ImportChangeTable.svelte: a row's field-level changes (UI-SPEC I5 Changes)"
  - "ImportRow.svelte: one row card, or a compact unchanged line (UI-SPEC I5)"
  - "import/components/index.ts barrel"
affects: [247-11, 247-12]
tech-stack:
  added: []
  patterns:
    - "Message text only through importMessages; file values only as text interpolation"
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/import/components/ImportSummary.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportSummary.type.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportSummary.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportChangeTable.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportChangeTable.type.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportChangeTable.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportRow.svelte
    - apps/frontend/src/lib/admin/questions/import/components/ImportRow.type.ts
    - apps/frontend/src/lib/admin/questions/import/components/ImportRow.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/import/components/index.ts
  modified: []
key-decisions:
  - "[Phase 247] An auto-created category has no place in the file, so its meta line is its kind and external id joined by the same ' · ' separator row.meta uses in all seven locales, not row.meta with an empty location"
  - "[Phase 247] The change table words any `draft` boolean as adminApp.questions.status.draft / .visible, and treats undefined, null and '' as the (empty) marker; `cleared` marks only the after-import side"
  - "[Phase 247] ImportRow's `categoryName` falls back to the row's categoryExternalId; the dialog (247-11) passes the display name"
requirements-completed: []
duration: 20min
completed: 2026-12-15
---

# Phase 247 Plan 10: Import preview components Summary

**The preview's three presentational components: the seven-count summary band, the row card (title, located meta, errors and notices with icon and hidden prefix, the answered-question confirmation, the change table), and the Field / Now / After import table. Each has axe-checked tests in every state, and none is mounted on a route yet.**

## Performance
- About 20 minutes, 2 tasks, 2 code commits, 10 files created.

## Task Commits
1. **Task 1: ImportSummary and ImportChangeTable:** `5573558b2`
2. **Task 2: ImportRow:** `79ccf4dad`

## Props
- **`ImportSummary`** (`<div>` rest props)
  - `summary: ImportPlan['summary']`
  - `absentCount: number`
  - `serverCheckPending?: boolean` (default false)
  - Renders `<dl data-testid="admin-import-summary">`. Each pair is a `<div data-testid="admin-import-summary-{key}">` with its `dt`/`dd`, in the order create, update, acknowledge, unchanged, errors, draftCategories, notices.
  - Counts are formatted with `Intl.NumberFormat(ctx.locale)`.
  - Errors > 0 adds `text-error` and a hidden `warning` icon.
  - Below the counts: `admin-import-absent`, then `summary.serverCheckPending` when the flag is set.
  - `admin-import-no-changes` appears only when create, update and errors are all 0.
- **`ImportChangeTable`** (`<table>` rest props)
  - `changes: ReadonlyArray<FieldChange>`, `mode: 'create' | 'update'`, `name: string`, `kind: 'category' | 'question'`
  - Has an sr-only caption `changes.caption { name }`.
  - Columns are `scope="col"`; each change has a row header `scope="row"` labelled with `changeLabel`.
  - Value rendering:
    - cleared: `changes.cleared`
    - empty: `changes.empty`, both markers `text-secondary`
    - `draft`: the status words
    - other booleans: `changes.true` / `changes.false`
    - numbers: in the locale
    - text: `whitespace-pre-line wrap-anywhere`
    - lists and objects: `<code class="whitespace-pre-wrap wrap-anywhere">`
- **`ImportRow`** (`<li>` rest props)
  - `row: ImportPlanRow`, `defaultLocale: string`, `compact?: boolean`, `categoryName?: string`
  - The card is `li[data-testid=admin-import-row][data-external-id][data-kind]`.
  - Title fallback order: file name in the UI locale, then the file name in the default locale, then the stored name, then the external id.
  - Meta is `row.meta` with `locationTable { row }` or `locationJson { position: position + 1, collection }`. An update of a question adds ` · row.inCategory`.
  - Errors and notices are worded through `issueMessage` / `noticeMessage` with `kind` set.
  - When the row needs confirmation, it shows `editor.confirm.counts` (or `countsUnknown`) and `SemanticChanges data-testid="admin-import-semantic"`, before the table.
  - The table appears for create and update outcomes.
  - `compact` renders the title and meta only, without the card classes.

## States tested (all with `expectNoAxeViolations`)
- **ImportSummary:** all zeros; errors > 0; create or update > 0 (no-changes absent); server check pending with rest props; locale number formatting. 5 tests.
- **ImportChangeTable:** update with every value kind; the marker, multiline and code classes; create with the status and category name label; published status. 4 tests.
- **ImportRow:** error row; JSON location; title fallbacks; notices; update with category and table; create; auto-category; confirmation with counts and order; unknown counts; compact. 10 tests.
- Red runs:
  - Task 1: `Failed to resolve import "./ImportChangeTable.svelte"` / `"./ImportSummary.svelte"`, `Test Files 2 failed (2)`.
  - Task 2: `Failed to resolve import "./ImportRow.svelte"`, `Test Files 1 failed (1)`.
- Green: `Test Files 3 passed (3)  Tests 19 passed (19)`.

## Gates (exit codes)
| Gate | Exit |
|------|------|
| `yarn workspace @openvaa/frontend check` (2884 files, 0 errors, 0 warnings) | 0 |
| `yarn assert:admin-kit-markup` (0 findings) | 0 |
| `yarn assert:comment-hygiene` | 0 |
| `yarn assert:unit-coverage` (0 violations) | 0 |
| eslint and prettier on `import/components` | 0 |
| `command grep -n "const { .*locale"` on the components | prints nothing |
| `command grep -rn "view-transition-name\|@html"` on `import/components` | prints nothing |
| staged-path guard on each commit | prints nothing |

## E2E
None in this plan. `command grep -rn "import/components" apps/frontend/src/routes` prints nothing because the components are not mounted on any route yet. The first E2E coverage comes in 247-12.

## Deviations from Plan
**1. [Rule 1 - Bug] A `displayName` argument type**
- **Found during:** Task 2's `check`.
- **Issue:** `row.names.file` / `.stored` are optional (`undefined`), but `displayName` takes `LocalizedString | null`.
- **Fix:** Passed `?? null`.
- **Commit:** `79ccf4dad`

There were no other deviations. The auto-category meta form is recorded as a decision.

## Threat Flags
None. All file text renders as Svelte text interpolation. The confirmation shows counts only (T-247-43, T-247-44, T-247-45 mitigated as planned).

## Self-Check: PASSED
- All 10 created files exist.
- Commits `5573558b2` and `79ccf4dad` are in `git log`.
