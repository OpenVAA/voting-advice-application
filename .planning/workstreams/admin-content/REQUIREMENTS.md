# Requirements: v2.21 Admin App — Component Harmonisation & Question Editing

**Workstream:** `admin-content` · **Branch:** `feat/admin-content-editing` · **Defined:** 2026-12-12 · **Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.

**Milestone goal:** an admin edits a project's questions and question categories in the Admin App, and moves them in and out in bulk as a table or JSON keyed by external ids, on Admin App components that share one consistent, accessible kit.

**Settled inputs:**
- Research: `research/SUMMARY.md` (with `STACK.md`, `FEATURES.md`, `ARCHITECTURE.md`, `PITFALLS.md`). Decision ids D1–D7 are SUMMARY's.
- Operator rulings (2026-12-12):
  - **D1 drafts:** a `draft` flag on both `questions` and `question_categories`, default published. A question is public only when neither it nor its category is a draft. `.agents/code-review-checklist.md`'s "no per-row publication column" line is amended in the same change: drafts are an editorial state; public visibility otherwise stays the section-3.4 all-of rule.
  - **D2 formats:** CSV and JSON; XLSX as a separable final plan.
    - D-18 amendment (Phase 247, 2026-12-15): CSV and XLSX tables gain dotted-path columns `<col>.<key>[.<subkey>…]`; choice structure stays in one JSON cell, per-choice label columns are exported by default (Columns: Default / All / None) and import accepts any mix.
  - **D3 audit:** question and category edits are not audited in v2.21.
  - **D4 library:** decided by the audit on evidence (default: native HTML + DaisyUI; at most headless `bits-ui`, never its Dialog).
  - **D5 choices in CSV:** one JSON cell per row (the researched per-choice columns were not chosen). JSON stays the lossless format. Partly amended 2026-12-15 (Phase 247 D-18): the JSON cell stays the layout for choice structure; per-choice label columns `choices.<id>.label.<locale>` are exported by default, under a Columns setting Default / All / None.
  - **D6 import default:** new question rows are imported as drafts; updated rows keep their status; categories the file names but the project lacks are created as drafts. Amended 2026-12-15 (Phase 247 D-02/D-03): a new question or category row with `draft: false` is published when it passes 245's readiness checks, otherwise it is an error; a category auto-created from a missing reference is always a draft.
  - **D7 dry run:** no rolled-back database dry run. The preview is built from client-side parsing and zod validation, re-validated on the server against the stored rows; the commit is one all-or-nothing `bulk_import` transaction whose refusal is reported to the admin in their language.
- Scope: the questions-and-categories item of todo `2026-10-08-admin-ui-first-update-the-most-crucial-admin-features`. Its app-settings, translation-override and contestant-user items stay pending.
- Coordination: v2.20 (`voter-production`, phases 217–229) runs on the same base and builds an Admin branding editor (its BRAND-05) and the Admin front page (its FRONT-04). Phases 240+ are this workstream's.

## v1 Requirements

### Component audit and kit (KIT)

- [x] **KIT-01**: An audit inventories every component and hand-written control on the Admin App's pages and records, per pattern, the kit component that replaces it, and a library decision (adopt headless `bits-ui` for named controls, or none) made on that evidence with a CSS and voter-bundle budget.
- [x] **KIT-02**: The Admin kit in `apps/frontend/src/lib/admin/components/` provides a form field with label, hint and error; a localized field across the project's locales; an error summary; a dialog and a confirm dialog with type-to-confirm, both native `<dialog>`; a persistent `aria-live` status banner; an empty state; and pagination and sorting on `AdminTable`. Each has a unit test with an axe check.
- [x] **KIT-03**: The existing Admin pages use the kit: no raw `btn`/`input`/`select` markup outside the kit, one select style, and no hand-assembled dialog.
- [x] **KIT-04**: Kit components use DaisyUI semantic colours only, so a project's runtime branding (v2.20) applies to them; any external library is importable only from `lib/admin/components/**` (lint-enforced) and adds nothing to the voter app's chunks or global CSS.
- [x] **KIT-05**: Admin navigation's "Jobs Monitoring" label is localised and the link to the missing factor-analysis page is removed.
- [x] **KIT-06**: An E2E axe project scans the Admin App's pages in light and dark scheme with no violation.

### Draft content model (MODEL)

- [x] **MODEL-01**: Questions and question categories carry a draft flag that defaults to published, so `bulk_import`, dev-seed templates and the E2E datasets keep publishing unchanged.
- [x] **MODEL-02**: A draft question, and every question in a draft category, is absent for anonymous voters, candidates and organization editors on every read path: the read policies, `get_questions`, the Supabase data provider and the server-side local adapter. A pgTAP role matrix (anon, candidate, party editor, project editor, project admin, another project's admin) proves it.
- [x] **MODEL-03**: A holder of `project.edit_questions` reads drafts in the Admin App; the Admin App's voter preview shows exactly what voters see.
- [x] **MODEL-04**: An answer to a draft question is refused on write; answers stored before a question returns to draft are kept.
- [x] **MODEL-05**: A question cannot name a category of another project; tightening a multiple-choice question's selection bounds is refused when stored answers would break them, as it already is for ranking questions.
- [x] **MODEL-06**: An admin sees, for any question, how many candidates and parties have answered it, and a save that would overwrite another admin's newer edit is refused as a conflict.

### Category and question management (MANAGE)

- [x] **MANAGE-01**: An admin lists the project's questions grouped by category, with filters by election, constituency, entity type, category type and draft state, and each question's answer count.
- [x] **MANAGE-02**: An admin creates, edits and deletes question categories, with every localized field in every project locale.
- [x] **MANAGE-03**: An admin reorders categories and questions by drag and by keyboard, and the new order is saved in one transaction.
- [x] **MANAGE-04**: An admin publishes and unpublishes a question or a category; publishing is refused with a reason until the item is ready (names, choices and translations present), and publishing a draft category states how many questions it makes public.
- [x] **MANAGE-05**: Deleting a question names how many answers it removes, requires type-to-confirm, and offers unpublishing instead; a category that still holds questions cannot be deleted, and the dialog says why.
- [x] **MANAGE-06**: The Admin App's navigation and front page link to question management.

### Question editor (EDIT)

- [ ] **EDIT-01**: An admin creates and edits a question of every question type, with each type's own fields (choices, scale, bounds, ranking settings).
- [ ] **EDIT-02**: Choices are edited with stable ids and an explicit `normalizableValue`; reordering choices never changes either.
- [ ] **EDIT-03**: Every localized field is edited in every project locale, and a missing translation is visible before publishing.
- [ ] **EDIT-04**: A new question gets an external id on creation, read-only afterwards; election, constituency, entity-type and category assignment are edited; `custom_data` written by the admin jobs is merged, never replaced.
- [ ] **EDIT-05**: An edit to an answered question that changes what stored answers mean (type, category type, choice meaning, scope) asks for confirmation naming the answer count; an edit the database refuses is shown as a localised message that names no candidate.
- [ ] **EDIT-06**: Leaving the editor with unsaved changes asks first, and a save conflict offers to reload the current version.

### Export and import (IO)

- [x] **IO-01**: One interchange format, defined by a zod schema in `@openvaa/app-shared` and versioned, describes question categories and questions with every reference given by external id (a question's category, elections, constituencies); dev-seed can load a file in it.
- [x] **IO-02**: An admin exports the project's questions and categories as JSON, losslessly, and re-importing an unchanged export changes nothing.
- [x] **IO-03**: An admin exports and imports CSV: one row per question or category, one column per localized field and locale, choice structure in one JSON cell (per-choice label columns by default, D-18); files with a byte-order mark or `;` delimiters (Nordic Excel) are read correctly, and exported cells are protected against formula injection.
- [x] **IO-04**: An import upserts by external id: absent columns and empty cells leave stored values unchanged, and localized fields and `custom_data` are merged with the stored row.
- [x] **IO-05**: A question naming a category external id the project lacks creates that category as a draft, in the same transaction as the questions; the preview lists each such category with the closest existing external id.
- [x] **IO-06**: Before committing, the admin sees a preview: rows to create, update and leave alone, the field-level changes, and every row's errors; nothing is written until a valid preview is committed, and the commit is all-or-nothing.
- [x] **IO-07**: The server trusts no part of the file: it re-validates the normalised data, stamps the project, and accepts only external-id references.
- [x] **IO-08**: An admin exports and imports XLSX in the same column layout as CSV (final, separable plan).

### Close (CLOSE)

- [x] **CLOSE-01**: An E2E project drives category and question management, the editor and a CSV/JSON round trip, mutating only rows it owns; voter and contestant E2E prove drafts never appear.
- [x] **CLOSE-02**: Every new user-facing string exists in all seven locales, in namespaced Admin message files.
- [x] **CLOSE-03**: The docs site and the project skills describe question management, the interchange format and the draft rule.
- [x] **CLOSE-04**: One complete full E2E run is green at milestone close, and the migration number and the v2.20 boundary are re-checked after the last rebase.

## Future Requirements

Note: per-choice CSV columns for translators (the D5 alternative) are no longer future (brought in by Phase 247 D-18).

- Audit trail of question and category edits (D3), generalising `admin_audit_log`
- A translation matrix / translator export
- A rolled-back server-side dry run (`import_questions` with `p_dry_run`, D7 alternative)
- Ordinal scale presets, live preview of a question as a voter sees it, matching-impact warning on publish
- Draft questions available to the admin LLM jobs (`p_include_drafts`)
- The other items of the "Admin UI, first update" todo: app-settings editor, translation overrides, contestant-user fixes

## Out of Scope

| Feature | Reason |
|---------|--------|
| Editable external ids | Immutable by trigger; references across files depend on it |
| Revisioned drafts (a draft copy of a published question) | Anti-feature: two versions of one question; unpublish-edit-publish covers it |
| Partial import (commit the valid rows) | Leaves a half-applied file; all-or-nothing is the rule |
| In-grid spreadsheet editing | The table is for overview; the editor is the edit surface |
| Cross-project question reuse | Not asked for; export/import between projects covers it |
| Restructuring the Admin front page, header or layout | Owned by v2.20 (FRONT-04, BAR-01); this milestone adds one entry |
| npm `xlsx` (SheetJS) | Frozen at 0.18.5 with CVE-2023-30533 and CVE-2024-22363 |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| KIT-01 | Phase 240 | Complete |
| KIT-02 | Phase 241 | Complete |
| KIT-03 | Phase 241 | Complete |
| KIT-04 | Phase 241 | Complete |
| KIT-05 | Phase 240 | Complete |
| KIT-06 | Phase 241 | Complete |
| MODEL-01 | Phase 242 | Complete |
| MODEL-02 | Phase 242 | Complete |
| MODEL-03 | Phase 242 | Complete |
| MODEL-04 | Phase 242 | Complete |
| MODEL-05 | Phase 243 | Complete |
| MODEL-06 | Phase 243 | Complete |
| MANAGE-01 | Phase 245 | Complete |
| MANAGE-02 | Phase 245 | Complete |
| MANAGE-03 | Phase 245 | Complete |
| MANAGE-04 | Phase 245 | Complete |
| MANAGE-05 | Phase 245 | Complete |
| MANAGE-06 | Phase 245 | Complete |
| EDIT-01 | Phase 246 | Pending |
| EDIT-02 | Phase 246 | Pending |
| EDIT-03 | Phase 246 | Pending |
| EDIT-04 | Phase 246 | Pending |
| EDIT-05 | Phase 246 | Pending |
| EDIT-06 | Phase 246 | Pending |
| IO-01 | Phase 244 | Complete |
| IO-02 | Phase 247 | Complete |
| IO-03 | Phase 247 | Complete |
| IO-04 | Phase 247 | Complete |
| IO-05 | Phase 247 | Complete |
| IO-06 | Phase 247 | Complete |
| IO-07 | Phase 247 | Complete |
| IO-08 | Phase 247 | Complete |
| CLOSE-01 | Phase 248 | Complete |
| CLOSE-02 | Phase 248 | Complete |
| CLOSE-03 | Phase 248 | Complete |
| CLOSE-04 | Phase 248 | Complete |

**Coverage:** 36 v1 requirements; 36 mapped to phases 240–248 (`ROADMAP.md`), none unmapped, none mapped twice.
