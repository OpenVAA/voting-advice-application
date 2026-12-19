---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 05
subsystem: docs-site
tags: [docs, close-03, admin-app, interchange-format, drafts]
requires:
  - phase: 248-04
    provides: "the import check contract { type: 'checked', stored, counts, answersFit } with no refusals field"
provides:
  - "docs site Admin App page: ## Questions (list, filters, categories, publishing, the draft rule, order, delete, editor, answered questions, conflicts) and ### Import and export"
  - "new docs page /developers-guide/backend/question-interchange-format, in the navigation after Data import and deletion"
  - "data-import page: the draft key bullet, ## Question import (admin_import_questions, admin_question_answers_fit)"
  - "publishers' guide pointer to the Admin App's Questions section"
affects: [248-06, 248-07]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - apps/docs/src/routes/(content)/developers-guide/backend/question-interchange-format/+page.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/admin-app/+page.md
    - apps/docs/src/routes/(content)/developers-guide/backend/data-import-and-deletion/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/preparing/the-statements-or-questions-posed/+page.md
    - apps/docs/src/lib/navigation.config.ts
decisions:
  - "The editor's types are documented as the ten the database knows, not eight: QUESTION_TYPE_KEYS offers every INTERCHANGE_QUESTION_TYPES entry"
  - "The JSON envelope key is `version`; `format_version` is the table form's column only"
  - "The new page sits after Data import and deletion in the navigation, moved by hand from the generator's append position; a re-run of generate:navigation reports no structural change"
metrics:
  duration: "about 45 min"
  completed: 2026-12-16
  tasks: 2
  files: 5
---

# Phase 248 Plan 05: Question management on the docs site Summary

The docs site now describes question management in the Admin App, the draft rule, the import and export, the question interchange format v1 and the database function behind the import, each read from the routes, the interchange sources and migrations 00033–00039.

## What was built

- **Admin App page** (`24d7a41c2`): the intro names the question screens and no longer counts "three experimental tools"; a `## Questions` section between Name-change requests and Tools (the admin menu's order) covers who (the four grants holding `project.edit_questions`), the list and its five filters, categories, publishing with the readiness rule, **the draft rule** (RLS plus `get_questions` for every caller, a draft category hides its questions, an admin in the voter app sees what anon sees, `OV011`, stored answers kept), order (`admin_reorder_questions`, order keys, `OV013`), deleting, the editor (ten types, locales, stable `choice-` ids), answered questions (the confirm dialog, `OV012`), conflicts (`OV007`) and the unsaved-changes guard; `### Import and export` covers the export (XLSX default, Columns setting, drafts included, images and unserved locales left out, refused rows), the 5 MB / 5,000-row file read in the browser, merge semantics and `#CLEAR`, the status of new rows and auto-created draft categories, the preview's five sections and the acknowledgement, the all-or-nothing commit through `admin_import_questions`, and `BODY_SIZE_LIMIT`. The Tools paragraph lists the questions link.
- **Interchange format page** (`24d7a41c2`): the JSON document with an example, category and question keys, references by external id, forbidden keys, localized values, choices, `custom_data`, error codes; the table form (columns, cells, dotted columns and the three Columns settings, losslessness); CSV (BOM, CRLF, `,`/`;`/tab, decimal comma, formula neutralising with `'`); XLSX; the import patch (absent means unchanged, `#CLEAR`, `clear_required`/`clear_not_allowed`/`near_clear_token`, rows reported, unserved locales, limits); loading with dev-seed.
- **Navigation** (`24d7a41c2`): `generate:navigation` added the route once; moved after Data import and deletion; prettier-formatted; the diff is the four added lines.
- **Data-import page** (`dc46fbb69`): a `draft` bullet (default `false`, written as given, absent leaves the stored status, `OV011`); "The frontend does not call either function" corrected to say the question import reaches `bulk_import` through `admin_import_questions`; a `## Question import` section (signature, SECURITY INVOKER, authenticated only, `42501`/`22023`/`OV007`, row locks, one `bulk_import` call, `OV012`, result shape, `admin_question_answers_fit`).
- **Publishers' guide** (`dc46fbb69`): one paragraph under "Statement text in all languages" pointing to the Admin App's Questions section.

## Gates (after the last edit)

| Gate | Exit | Result |
| --- | --- | --- |
| `yarn workspace @openvaa/docs check` | 0 | 493 files, 0 errors, 0 warnings |
| `yarn workspace @openvaa/docs validate:links` | 0 | Total findings: 0 (anchor 0, nav-route 0) |
| `yarn workspace @openvaa/docs test:unit` | 0 | 8 files, 48 tests passed |
| `yarn format:check` | 0 | All matched files use Prettier code style |

Staged-path guard printed nothing before both commits. No E2E project serves the docs site; this plan makes no E2E run and changes no project's count. Full-suite expectation for 248-07 stays 1152.

## Commits

- `24d7a41c2` docs(248-05): question management and the interchange format on the docs site
- `dc46fbb69` docs(248-05): draft key, admin_import_questions and the publishers' pointer

## Deviations from Plan

### Code over plan or research

1. **Ten question types, not eight.** The plan's action and the research say "eight types". `QUESTION_TYPE_KEYS` (`lib/admin/questions/labels.ts`) and the editor's type select cover all ten `INTERCHANGE_QUESTION_TYPES`; the page lists the ten by their English UI labels.
2. **`version`, not `format_version`, in the JSON envelope.** The plan's action names `format_version` for the envelope; the schema's key is `version` (`QuestionInterchangeSchema`), and `format_version` is the table's first column. The page says so.
3. **Tab delimiter.** The plan names BOM, `;` and decimal comma; `readCsv` also takes a tab delimiter (`utils/csv.ts`), which the page states. `packages/app-shared/README.md` § CSV still says `,` or `;` only, and line 23 still says "CSV, and later XLSX": both are for 248-06's README pass.
4. **[Rule 1 - stale docs] Factor-analysis sentence removed.** The Tools paragraph said the home page shows a disabled factor-analysis link; `bc53df3f1` (240-01) dropped it. The paragraph now lists the questions link and nothing else changed there.
5. **Navigation position.** The generator appends new routes at the end of their section; the entry was moved next to Data import and deletion, and a second `generate:navigation` run reported "No structural changes". The generator's double-quote/tab output was reformatted with the docs workspace's prettier, so the committed diff is four lines.

The 248-04 contract change is honoured: no page mentions a `refusals` field or the removed `refused_invalid` / `refused_category` codes; the import is described by what the check and commit answer now.

## Known Stubs

None.

## Threat Flags

None: documentation only. T-248-08 is mitigated by writing the draft rule from migration 00033's header, `get_questions`' header in 00037 and the data provider's use of `get_questions`, cross-checked against the 248-01 `perm-question-drafts` spec (voter, candidate and admin-in-voter-app tests). T-248-09 is documented: the page explains the leading `'`.

## Self-Check: PASSED

- FOUND: apps/docs/src/routes/(content)/developers-guide/backend/question-interchange-format/+page.md
- FOUND: `## Questions` in admin-app/+page.md; `question-interchange-format` in navigation.config.ts; `admin_import_questions` in data-import-and-deletion/+page.md
- FOUND: 24d7a41c2, dc46fbb69
