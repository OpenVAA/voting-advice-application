# Phase 247: Question Import and Export - Research

**Researched:** 2026-12-15
**Domain:** Bulk export and import of question categories and questions (JSON, CSV, XLSX) in the Admin App: table-form codec extensions, a pure import planner (match, merge, validate, diff, notices), a server check and a single-transaction commit with optimistic concurrency, and the Import/Export dialogs.
**Confidence:** HIGH for the codebase facts, the database behaviour and the package facts read from the npm registry. MEDIUM for Excel's behaviour with CSV files (long-standing, but not re-tested here). LOW where marked `[ASSUMED]`.

## Summary

Every building block named in CONTEXT exists, but three of them do not fit the import as they stand. (1) The format's parse is a **document** parse: `InterchangeQuestionSchema` requires `type` and `category` on every question and runs the choice preflight on the row as given. An update row that leaves those columns out, which IO-04 says must mean "unchanged", is refused today. The import therefore needs a **patch** parse (every key optional except `external_id`), a merge with the stored row, and the full schema run on the **merged** row, with issues mapped back to the file's row and column. (2) `bulk_import` replaces every jsonb column it is given whole and never names `updated_at`, so the 243 version guard (`enforce_row_version`, OV007) does not apply to it. D-12's staleness check and D-13's "merge against the rows read inside the transaction" therefore need a thin SECURITY INVOKER wrapper RPC that locks the touched rows, compares their versions with the preview's, and then calls `bulk_import`. (3) The interchange preflight does not check the voter-safety rules the editor enforces (number `min === max`, an ordinal scale whose values are all equal). Those rows are accepted by the database and then make `@openvaa/data` throw for voters (246 Pitfall 1). The import must run the same rule.

The recommended shape is one pure planner, `planQuestionImport`, in `apps/frontend/src/lib/admin/questions/import/`. It takes the parsed patch, the stored rows (in interchange form, with versions), the answer counts and the project's locales. It returns an `ImportPlan`: one entry per row with its outcome (create, update, unchanged, error), its field-level changes, notices, readiness and semantic changes, plus the auto-created draft categories, the new order keys, the commit items and the staleness evidence. The browser runs it to render the preview. The server runs it again in the check action (against freshly read rows) and again in the commit action, then sends the commit items with their evidence to the wrapper RPC. Format changes (clear token, dotted-path columns, cell neutralisation, the patch parse) go into `@openvaa/app-shared`'s interchange module as additive **v1** changes. The format has never left this unmerged branch, and dev-seed's loader keeps reading every existing v1 file.

XLSX is the separable final plan. Use `read-excel-file` and `write-excel-file` from the npm registry, pinned exactly, imported dynamically from the browser entries. Each is about 20 KB gzip [VERIFIED: esbuild of the browser entries in a scratch install], MIT, with no install scripts. Both spawn `blob:` Web Workers. The app sends no CSP today, so that works, but jsdom unit tests need `worker: false` or the `universal-single-thread` entry. The repo's 7-day `npmMinimalAgeGate` rules out today's latest releases. As of 2026-12-15 the newest admissible versions are `read-excel-file@9.3.25` (2026-12-07) and `write-excel-file@4.1.8` (2026-12-07). Re-resolve at execution time.

**Primary recommendation:** Build the import as patch parse → pure planner (shared by browser and server) → server check → one wrapper RPC (`admin_import_questions`, migration `00039`, pgTAP `84`) that checks versions under row locks and calls `bulk_import`. Keep every format change additive in v1. Use `#CLEAR` as the clear token. The table form neutralises formula-leading cells on write and restores them on read, and the same rule escapes a stored literal `#CLEAR`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Read file bytes, CSV/JSON/XLSX decode, table → patch parse | Browser | — | D7/STACK: parse client-side; XLSX never reaches the server (no zip/XML parser server-side) |
| Format codec (table form, clear token, dotted columns, neutralisation) | Shared package (`@openvaa/app-shared`) | dev-seed (Node) | One codec for browser, server and dev-seed (IO-01) |
| Import planning (match, merge, validate merged, diff, notices, closest id, order keys) | Shared pure module (`lib/admin/questions/import/`) | Browser + Frontend server both call it | Browser for the preview; server re-runs it as the authority (IO-07) |
| Stored-row read, answer counts, scope id ↔ external id maps | Frontend server (admin session) | Database (RLS) | Writer on the admin's session, never service role |
| Server check (D-08) and commit (D-13) | Frontend server (form actions) | Database | `adminFormAction` gate first; zod re-validation; project stamped from the adapter |
| Version check under lock, collection whitelist, all-or-nothing write | Database (`admin_import_questions` → `bulk_import`) | — | Only the database can make check and write one transaction |
| Answer-breaking refusal (OV012), cross-project category, draft visibility | Database (triggers, RLS) | Frontend server (maps codes to keys) | The triggers decide; messages name no candidate |
| Export document build | Frontend server (read rows → `questionInterchangeFromStoredRows`) | Browser (flatten → CSV/XLSX bytes, download) | Server reads every column and maps uuids to external ids; the browser serialises |

## User Constraints (from CONTEXT.md)

<user_constraints>

### Locked Decisions

#### Carried forward (not re-discussed)
- Operator rulings D2 (CSV + JSON; XLSX as the final, separable plan, never npm `xlsx`; `read-excel-file` + `write-excel-file` with exact pins, browser only, lazy-loaded), D5 (choices in one JSON cell), D7 (no rolled-back server dry run; preview built in the browser, re-validated on the server; commit is one `bulk_import` transaction, refusals localised). D6 is **amended** by D-02 and D-03 below.
- An empty cell or an absent column is "unchanged". Localized fields and `custom_data` are merged with the stored row, never replaced whole (IO-04).
- Format v1 refuses `image` (`forbidden_key`), so exports leave images out (see D-17). Import never touches stored images.
- Phase 247 owes an `invalid_number` message in its import catalogue (`adminApp.import.json`; 246-03, 246-18).
- Migrations append after `00037`; re-check both coordination branches' `migrations/` before the phase closes. `origin/feat/multi-tenant-foundations` collides on 00029–00032 and pgTAP 80–89 (pre-246, an operator merge-order item).

#### Status and order on import
- **D-01 — `draft` cell on an updated row is ignored.** An updated category or question always keeps its stored status. Publishing stays a deliberate act in the list, with 245's readiness checks. Where the file's cell differs from the stored status, the preview shows a notice ("draft cell ignored; status stays X").
- **D-02 — New question rows: draft unless the file says `false`, and only if ready.** An empty `draft` cell or `true` makes the new question a draft. `false` publishes it, but only if it passes the same readiness checks as 245's Publish (`apps/frontend/src/lib/admin/questions/readiness.ts`: names, choices, translations). A row that is not ready is an error in the preview, with 245's reasons, and blocks the commit. **This amends D6 and roadmap Phase 247 success criterion 3** ("new questions arrive as drafts") to "new questions arrive as drafts unless the file says `draft: false` and the question is ready". Update ROADMAP.md and REQUIREMENTS.md (D6) in the same change.
- **D-03 — New category rows: same rule as questions.** An explicit new category row with `draft: false` is published only if it passes 245's category readiness checks. The preview states how many questions it makes public, as 245's Publish does. A category **auto-created** from a missing reference is always a draft (IO-05, unchanged).
- **D-04 — `sort_order` cells are honoured when given.** A non-empty `sort_order` is written as given, so reordering in a spreadsheet works and export → unchanged import is a no-op. A new row with an empty cell goes last in its category (questions) or last among categories, through `orderKeys` (`packages/app-shared/src/utils/orderKeys.ts`, the 246 D-06/D-12 rule `lastKeyInCategory + 1`; several new rows keep file order). An updated row with an empty cell keeps its stored key. Readers sort by category position, then question position (246 D-11).
- **D-05 — An explicit clear token.** Import can clear a stored value only through a reserved token, never through an empty cell. Scope: optional top-level fields (for example `color`, `subtype`, `short_name`, `info`) and single locales of a localized field (for example `info.sv`). It never clears a required value (such as `name` in a required locale): that is an error in the preview. It never clears keys inside `custom_data` or `settings`; those stay merge-only. The token must read the same in CSV, XLSX and JSON and survive Excel. The literal and the format handling (an additive v1 change, or version 2 with v1 still read) are at Claude's and the researcher's discretion (see Discretion). The preview shows every clear as a before → (cleared) change.

#### Pitfall notices (a general rule)
- **D-06 — The preview shows an info notice for every pitfall it can detect.** This is an operator rule, not a list to stop at. At least:
  - an empty cell over a non-empty stored value ("left unchanged; use the clear token to remove it");
  - an ignored `draft` cell (D-01);
  - a new row arriving as a draft because its cell was empty;
  - a missing category auto-created as a draft, with the closest existing external id (D-11);
  - locale columns the project does not serve;
  - stored items absent from the file, left unchanged (D-16).

  Notices never block the commit. Errors do. The researcher lists further pitfalls from PITFALLS.md and the fixtures, for example `007`-style ids, decimal commas, multiline `info` and BOM/`;` files.

#### Answered questions
- **D-07 — A semantic change to an answered question needs one acknowledgement.** The preview runs the editor's `semanticDiff` (`apps/frontend/src/lib/admin/questions/semanticDiff.ts`) against the stored row, with the answer counts from `admin_question_answer_counts`. It lists every affected row with its candidate and party answer counts and the changes in plain words, the same wording as the editor's D1 dialog (246 D-15 included: a filled-in translation is not `choiceLabel`). Commit stays disabled until the admin ticks one confirmation covering all of them. The server re-runs `semanticDiff` at commit and refuses the commit if the set of semantically changed rows differs from the set acknowledged.
- **D-08 — Server check before Commit is enabled.** Once the browser parse is clean, a server action re-validates the normalised data against the stored rows and answers (D7, IO-07). It stamps the project, accepts only external-id references, checks other-project categories, and applies the bounds and ranking rules from MODEL-05 and the type-change rules. It reports per row, localised, the rows the database would refuse, naming no candidate (246's `questionRefusals.ts` mapping). A refusal that still arrives at commit (a race) rolls back everything and is reported in the admin's language.

#### Preview and commit flow
- **D-09 — The import is a dialog on the questions list.** It uses the kit's `AdminDialog` (native `<dialog>`, never bits-ui's) and opens from an Import action on `/admin/questions`. Its steps: choose a file, preview, commit, result. On success the list refreshes. The dialog must handle a long preview, scrolling inside the dialog. Its size and layout are for the UI spec (`/gsd-ui-phase 247`). The View Transition invariant holds: no named document transition while the dialog is open.
- **D-10 — Layout: a summary, then grouped rows.** The summary counts: to create, to update, unchanged, with errors, new draft categories, needing acknowledgement, notices. Then come the sections in this order: Errors; Needs acknowledgement (D-07); Create; Update, with a field-level before → after per locale; Unchanged, collapsed. Notices sit inline on their rows. Commit is disabled while any error remains or the acknowledgement is unticked. Errors carry their 1-based row and column header (the table-form issues already do).
- **D-11 — "Did you mean" is information only.** A question naming a category external id the project lacks shows "creates draft category X; closest existing: Y". To use Y, the admin fixes the file and uploads it again. Nothing is remapped in the preview.
- **D-12 — Staleness: refuse the commit and rebuild the preview.** The preview records every touched row's `updated_at`, and for creates the absence of the external id. If any of them changed by commit time, the commit is refused as a conflict ("changed since the preview") and the dialog offers to rebuild the preview from the same file. This reuses 243's version-conflict check (MODEL-06).
- **D-13 — The commit is one transaction.** Auto-created draft categories, explicit category rows and question rows go through one `bulk_import` call or one wrapper RPC, chosen by the planner, with the merge applied server-side against the rows read inside that transaction. Partial commits never happen.

#### Export
- **D-14 — The export is always the whole project.** Every category and question, drafts included with their `draft` cell, whatever the list's filters show.
- **D-15 — A CSV or XLSX export has a column for every locale the project serves.** It carries one column per localized field per project locale, even where the column is empty, so a translator sees what is missing. JSON carries only the values present (canonical form). Exported cells are neutralised against formula injection (IO-03; T-244-15 transferred).
- **D-16 — Rows absent from the file are left untouched.** An import only creates and updates. It never deletes and never unpublishes. Deleting stays in the list (MANAGE-05). The summary states "N stored items not in the file are left unchanged".
- **D-17 — A notice at export when images are left out.** When any exported item has an image, a status banner says how many images were not exported and that stored images are kept on import.

#### Dotted-path columns (`col.key.subkey`)
- **D-18 — The table form gains dotted-path columns, and the export has a column-expansion setting.** A column `<col>.<key>[.<subkey>…]` sets one nested value. On import it is merged with the stored value under the same rules as any cell: empty means unchanged, and the D-05 token clears. Choices are addressed by their stable id: `choices.<choiceId>.label.<locale>`, `choices.<choiceId>.normalizableValue`. Such a column updates the existing choice with that id. A choice id the row neither stores nor declares in its `choices` cell is an error. The export offers a dropdown, **Column expansion: Default / All / None**:
  - **Default:** localized text is expanded. That is `name.<locale>`, `short_name.<locale>`, `info.<locale>` (as today), plus `choices.<id>.label.<locale>` for every choice and every project locale. Structure stays in JSON cells: the choice ids and their order, `normalizableValue`, `custom_data`, `settings`.
  - **All:** every object path is expanded, including `custom_data.*`, `settings.*` and every choice key.
  - **None:** nothing is expanded. Each localized field and `choices` is one JSON cell.

  Import accepts any mix of these layouts, so every export setting round-trips as a no-op (IO-02). If one row's JSON cell and a dotted column set the same path to different values, that is an error. **This partly amends D5** ("choices in one JSON cell"): the JSON cell stays the layout for structure, and per-choice label columns (the per-choice-columns alternative) come in by default. Record the amendment in REQUIREMENTS.md beside D2's ruling text. The researcher decides whether this is an additive v1 table-form change or version 2. Version 1 tables, including dev-seed's `.csv` loading, must still read. D-15's "a column per project locale even when empty" applies to the expanded localized columns. Choice-label columns follow each question's own choice ids, so the header is the union across questions, and cells for choice ids a row does not have stay empty and are not errors. The planner keeps that rule consistent with the ragged/unknown-column checks.

### Claude's Discretion
- The clear token's literal and its JSON form (D-05). It must survive Excel, must not collide with real content, and must be documented in the format's docs. Also whether this is an additive v1 change or format version 2 (v1 files must still be read, and dev-seed's loader must keep working).
- How the merge is computed server-side: in the server action before `bulk_import`, or inside a SECURITY INVOKER wrapper RPC. The constraint is D-13's single transaction plus D-12's staleness check.
- The shape of D-12's evidence (per-row `updated_at`, or a digest of the touched rows).
- The "closest existing external id" metric (for example Levenshtein over the project's category external ids).
- File names of exports (for example `<project>-questions-<date>.csv`), the export menu's shape, and file-size and row limits.
- Whether the export offers JSON, CSV (and later XLSX) as one menu or as separate buttons.

### Deferred Ideas (OUT OF SCOPE)
- Remapping a missing category to the suggested existing one inside the preview (D-11 chose information only).
- Filtered export (only the rows the list's filters show).
- Unpublishing or deleting stored items absent from an import file.
- Clearing keys inside `custom_data` or `settings` through import.
- From REQUIREMENTS.md § Future: a dedicated translator export, a rolled-back server dry run, an audit trail. (Per-choice label columns are no longer deferred; D-18 brings them in.)

### UI contract (approved, not re-opened)
`247-UI-SPEC.md` (approved 2026-12-15) is the binding visual and interaction contract: test ids, copy keys, focus, sections, the 5 MB / 5,000-row limits (Q-06), file names (Q-05), one Export dialog with a Format radio and a Columns select (Q-04). This research does not restate it. It flags below where a literal reading would ship a defect: the 512 KB request-body limit (Pitfall 2), tab-separated files (Pitfall 9), and issue parameter names (Pitfall 12).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| IO-02 | JSON export, lossless; unchanged re-import changes nothing | Export = server read of every column → `questionInterchangeFromStoredRows` (exists). No-op proof needs canonical comparison in the planner (Pattern 3, Pitfall 5) for every expansion setting (D-18). Round-trip property test over `fixtures/allQuestionTypes.v1.json` plus stored rows with `custom_data` job keys |
| IO-03 | CSV one row per item, a column per localized field and locale, choices JSON cell, BOM / `;` read, formula neutralisation | `writeCsv`/`readCsv` exist (BOM, CRLF, `,`/`;`). Add cell neutralisation/restoration to the table form (Pattern 5); decimal comma in number codecs (Pitfall 8); Excel opens a comma CSV in one column under Nordic regional settings (Pitfall 9) |
| IO-04 | Upsert by external id; empty/absent = unchanged; localized and `custom_data` merged | Patch parse (Pattern 1) plus merge (Pattern 2). `bulk_import` writes only the keys present, and the commit sends only changed columns. `#CLEAR` token for clears (Pattern 4) |
| IO-05 | Missing category → draft category in the same transaction; closest existing id | Planner emits auto-category items (`draft: true`, last order key). They go in the same `p_data` (`question_categories` is processed before `questions` in `bulk_import`). Closest id: bounded Levenshtein / OSA (Don't Hand-Roll note) |
| IO-06 | Preview with create/update/unchanged, field changes, errors; nothing written until a valid preview is committed; all-or-nothing | `ImportPlan` drives the UI-SPEC sections. Commit only via the wrapper RPC (one transaction). pgTAP proves a later failing row leaves no auto-created category |
| IO-07 | Server trusts nothing: re-validate, stamp project, external-id references only | Commit action re-parses the posted patch with the same zod schemas and re-plans against freshly read rows. The wrapper RPC whitelists two collections, refuses `project_id`/uuid references in items, and stamps `p_project_id` (Pattern 6) |
| IO-08 | XLSX in the same layout as CSV (final, separable plan) | `read-excel-file/browser` `readSheet(file, { trim: false })`, `write-excel-file/browser` with every cell `type: String`. Both dynamically imported, exact pins (Standard Stack, Pitfall 10) |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E cardinal rule:** no failing, flaky or "did not run" test. Within the phase: targeted per-project runs (each new or rewritten test red first, then green), one targeted green run per affected project after a plan's last code commit, and per-plan test-count deltas and title pins against the last full run. **The phase's final plan makes one complete full run.** A void run (exit 8) is not evidence.
- **Last full run on record:** `246-full`, **1114/1114** (246-18-SUMMARY; STATE.md's "Last full run" line still names `245-full` and should be updated).
- Run E2E only through the phase's hold script, modelled on `phases/246-question-editor/scripts/e2e-hold.sh` (db reset, applied-versions check, `tests/scripts/e2e-run.sh --no-db-reset --no-watch [--project p]`). In this cloud box, run `openvaa-stack-up` first. `E2E_SLOW_HOST=1` gives 3 workers and 180 s.
- **Comment hygiene:** no history, no `.planning` paths or `D-NN` ids in code comments; TSDoc on exports.
- **Localization:** every string in all 7 locales (`da en et fi fr lb sv`) in `apps/frontend/messages/<locale>/adminApp.import.json`. Never `adminApp.common.json` (v2.20 owns it). Regenerate `translationKey.ts` (`yarn workspace @openvaa/frontend generate:translation-key-type`) and keep `yarn assert:i18n-catalog-namespaces` green.
- **WCAG 2.1 AA:** axe in every component unit test (`expectNoAxeViolations`). Light and dark scans of the new dialog states in `admin-questions` (`declareLightAndDarkScans`).
- **Svelte 5 context rule:** never destructure reactive accessors. Read `ctx.X`.
- **Results-navigation invariants:** no `view-transition-name` while a dialog is open. Import and export are in-page state, never navigations.
- **Admin writes:** `adminFormAction` (gate first), zod from app-shared, `SupabaseAdminWriter` on the admin's session (never service role), `scopedFrom` reads (`assert:project-scoped-queries`). The triggers and RLS decide.
- **Admin kit markup:** no raw `<button>`, `<select>`, `<textarea>`, non-hidden `<input>`, `<dialog>`, `btn` classes or non-semantic colours under `routes/admin/**` and `lib/admin/**` (`yarn assert:admin-kit-markup`).
- **Schema change:** one appended migration per phase, written late (next free: **`00039`**; pgTAP next free: **`84`**). Also `yarn db:types`, `yarn db:lint:sql` (needs `yarn db:start`), the `migrations.manifest.json` entry, and `check:schema-equivalence` (the `schema/` copy must equal the migrated DB). Gates: `assert:migrations-frozen` and `assert:rpc-nullability`. A `bulk_import` change would need dev-seed `permittedKeys` parity; the recommended wrapper leaves `bulk_import` unchanged.
- **`@openvaa/app-shared` is ESM-only and builds each module as its own entry (246 D-14).** Import code must stay out of voter chunks. Record `measure.mjs` before and after (241/245/246 practice).
- **Dependencies:** `.yarnrc.yml` has `npmMinimalAgeGate: 7d` and `enableScripts: false`. CI's `yarn audit:deps` fails only at high severity.
- **Code review checklist:** `.agents/code-review-checklist.md` applies to every plan.

## Standard Stack

### Core (existing, reused)
| Module | Location | Purpose | Note |
|--------|----------|---------|------|
| Interchange schema and parse | `packages/app-shared/src/data/interchange/` | `parseQuestionInterchange` (document mode), `flattenQuestionTable`/`unflattenQuestionTable`, `questionInterchangeFromStoredRows`, `toBulkImportItems`, `issuesFromZod`, `INTERCHANGE_ERROR_CODES` (37 codes + csv's `not_utf8`/`unclosed_quote`) | [VERIFIED: codebase] |
| CSV | `packages/app-shared/src/utils/csv.ts` | RFC 4180, BOM, CRLF, `,`/`;` detection, `not_utf8`, `unclosed_quote` | Writer always uses `,` and quotes `,` `;` `"` CR LF [VERIFIED: codebase] |
| Order keys | `packages/app-shared/src/utils/orderKeys.ts` | Last-in-category key, re-keying (`ORDER_KEY_EPSILON` 1e-9) | [VERIFIED: STATE.md 246 decisions] |
| Editor rules | `apps/frontend/src/lib/admin/questions/{semanticDiff,readiness,readinessMessages,questionRefusals,questionForm,scopeFields,labels}.ts` | Semantic diff (takes `QuestionFormModel`; use `rowToFormModel` on the merged row), readiness, project locales, refusal keys | [VERIFIED: codebase] |
| Writer | `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` | `readQuestionManagement` (list columns only), `questionAnswerCounts`, SQLSTATE mapping (OV007 changed, OV012 answers, P0001/23514/22023 invalid, 42501 forbidden) | Needs new methods (Pattern 7) |
| Gate | `apps/frontend/src/lib/server/admin/requireAdminAction.ts` | `adminFormAction(handler)` | [VERIFIED: codebase] |
| Kit | `apps/frontend/src/lib/admin/components/` | `AdminDialog`, `FormField` (`file`, `select`, `checkbox`), `StatusBanner`, `errorSummary` | [VERIFIED: codebase] |
| zod | catalog `^4.6.6` | Patch schemas | Existing |

### Supporting (new, XLSX plan only)
| Library | Version (pin exactly) | Purpose | When to Use |
|---------|---------|---------|-------------|
| `read-excel-file` | `9.3.25` (2026-12-07), or the newest release older than 7 days at install time | `import('read-excel-file/browser')` → `readSheet(file, { trim: false })` | XLSX import only, dynamically imported in the browser |
| `write-excel-file` | `4.1.8` (2026-12-07), or the newest release older than 7 days at install time | `import('write-excel-file/browser')` → `writeExcelFile(rows, { sheet, stickyRowsCount: 1 }).toBlob()` | XLSX export only, dynamically imported in the browser |

Registry facts [VERIFIED: npm registry, 2026-12-15]: latest `read-excel-file@9.3.28` (2026-12-14) and `write-excel-file@4.1.17` (2026-12-14) are inside the 7-day gate. Release cadence: 8 and 16 releases since 2026-12-05. Licence MIT for both and for `fflate`, `saxen`, `worker-f`, `unzipper-esm` and `archiver-node`. No `install`/`postinstall` scripts. `read-excel-file@9.3.25` depends on `saxen ^11.1.0` (resolves 11.2.0), `fflate ^0.8.3` (0.8.4, published 2026-12-07 05:46 UTC, inside the gate's edge until 2026-12-14; fine today), `worker-f ^0.1.12` and `unzipper-esm ^0.13.3`. `write-excel-file@4.1.8` depends on `fflate ^0.8.2` and `archiver-node ^8.0.9`, whose Node-only tree pulls about 35 more packages into the lockfile but not into the browser bundle. Browser bundle (esbuild, minified): read 70 KB / **20.3 KB gzip**, write 75 KB / **20.9 KB gzip**. `fflate` is already in `yarn.lock` (`^0.8.3`). `npm audit` reports 4 **moderate** findings through `archiver-node → minimatch/readdir-glob` (Node path only). The CI gate fails at high only.

**Installation (XLSX plan):**
```bash
yarn workspace @openvaa/frontend add read-excel-file@9.3.25 write-excel-file@4.1.8   # exact; re-check the age gate first
```

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Wrapper RPC with version check | Plain `bulk_import` from the action | No version guard (bulk_import never names `updated_at`). The read in the action and the write are two transactions, so D-12/D-13 cannot be met |
| Merge in SQL inside the wrapper | Merge in TypeScript (planner) + version check under lock in SQL | SQL merge would duplicate the localized/choices/dotted/token rules in plpgsql. Pinning the versions makes the TS merge equivalent to a merge "against the rows read inside the transaction" (Pattern 6) |
| Additive v1 | Format version 2 | v2 forces every exported file, fixture and dev-seed reader through a version switch for no consumer benefit: v1 has never left this branch |
| `read-excel-file`/`write-excel-file` | npm `xlsx`, `exceljs` | Ruled out (D2, Out of Scope: CVE-2023-30533, CVE-2024-22363; exceljs stale and heavy) |

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| `read-excel-file` | npm | first published 2018-03-21 (8+ yrs) | not checked (`api.npmjs.org` blocked by this session's proxy) | gitlab.com/catamphetamine/read-excel-file | [OK] (`slopcheck install -e npm`) | Approved (XLSX plan only; exact pin) |
| `write-excel-file` | npm | first published 2021-06-17 (5+ yrs) | not checked (same) | gitlab.com/catamphetamine/write-excel-file | [OK] | Approved (XLSX plan only; exact pin) |

**Packages removed due to slopcheck [SLOP] verdict:** none. A first slopcheck run without `-e npm` checked PyPI and reported SLOP. That is an ecosystem mis-detection, not a finding.
**Packages flagged as suspicious [SUS]:** none. Both were named by the milestone's own STACK research and operator ruling D2 and confirmed on the npm registry. They were not discovered from Context7 or official docs in this session, so by the provenance rule the names stay `[ASSUMED]` for the planner's human-verify checkpoint before install.

## Architecture Patterns

### System Architecture Diagram

```
EXPORT
 [Export dialog: format, expansion] --POST ?/exportQuestions--> [adminFormAction gate]
      --> writer.readQuestionInterchangeRows()  (every column + image presence + updated_at, scopedFrom)
      --> election/constituency id->external_id maps
      --> questionInterchangeFromStoredRows()  --(issues: missing_external_id / unresolved_reference)--> refusedRows banner
      --> { document, imageCount, projectName }
 [browser] JSON: JSON.stringify(document)
           CSV : flattenQuestionTable(document, {locales, expansion}) -> neutralise -> writeCsv (BOM, CRLF)
           XLSX: same rows -> import('write-excel-file/browser') -> every cell type String
      --> Blob -> <a download="{project}-questions-{date}.{ext}">

IMPORT
 [file input] --size/type check--> bytes
   JSON: JSON.parse ----------------------------\
   CSV : readCsv -> rows ------------------------+--> parseQuestionImport (PATCH mode, locales)
   XLSX: import('read-excel-file/browser') ------/      |  errors? -> preview with errors only (no server check)
         readSheet(trim:false) -> cells as text         v
                                             patch document (+ row/column sources)
                                                        |
           POST ?/checkImport (patch, ≤ body limit) ----+
           [server] gate -> zod re-parse of patch -> read stored rows + counts + scope maps
                    -> planQuestionImport(patch, stored, counts) -> answer-fit check for semantic rows (optional RPC)
                    <- { stored (interchange form + versions), counts, scope maps, rowRefusals }
           [browser] planQuestionImport(patch, stored, counts)  -> ImportPlan -> preview sections, summary, notices
                                                        |
           admin ticks acknowledgement (if any) -> POST ?/commitImport (patch, evidence, acknowledged ids)
           [server] gate -> zod -> re-read -> planQuestionImport -> compare evidence & semantic set
                    -> stale? fail(409 stale) | errors? fail(422) | else
                    -> rpc admin_import_questions(p_project_id, p_data = commit items, p_versions = evidence)
                           [DB, one transaction] user_can(edit_questions) -> whitelist collections -> refuse project_id/uuid refs
                           -> lock rows FOR UPDATE (id order) -> compare updated_at / absence -> OV007 on any mismatch
                           -> PERFORM bulk_import(stamped items)  -> triggers: OV012, P0001, 23514, 42501
                    <- created/updated counts | mapped refusal key (no DB text)
           [browser] result step -> invalidateAll() -> page banner
```

### Recommended Project Structure
```
packages/app-shared/src/data/interchange/
├── questionInterchangeTable.ts       # + dotted-path columns, expansion option, cell neutralise/restore, decimal comma notice data
├── questionInterchangeClear.ts       # QUESTION_INTERCHANGE_CLEAR_TOKEN = '#CLEAR', isClearToken, near-token detection
├── parseQuestionImport.ts            # PATCH mode: every key optional but external_id; token allowed where clearable
├── questionInterchangeErrors.ts      # + conflicting_value, unknown_choice_id, clear_required, clear_not_allowed, ...
└── fixtures/                         # + nordicExcel.csv (BOM, ';', decimal comma), multiline-info, 007 ids, formula cells
apps/frontend/src/lib/admin/questions/import/
├── planQuestionImport.ts             # pure: match, merge, validate merged, diff, notices, order keys, evidence, commit items
├── mergeItem.ts                      # localized per-locale merge, custom_data/settings key-wise, choices by id, token clears
├── fieldChanges.ts                   # field-level before/after list for the change table (only changed paths)
├── closestExternalId.ts              # bounded edit distance
├── questionSafety.ts                 # voter-safety rules shared with the editor (rangeEmpty, scaleFlat, ...)
├── readImportFile.ts                 # File -> rows/doc (CSV, JSON; XLSX via dynamic import in the XLSX plan)
├── writeExportFile.ts                # doc -> Blob (JSON, CSV; XLSX in the XLSX plan)
├── importMessages.ts                 # issue/notice/refusal -> key + params (UI-SPEC)
└── components/                       # ExportDialog, ImportDialog, ImportSummary, ImportRow, ImportChangeTable (+ .type.ts, tests)
apps/frontend/src/routes/admin/(protected)/questions/
└── +page.server.ts                   # + exportQuestions, checkImport, commitImport actions (or a sibling *.server.ts module)
apps/supabase/supabase/
├── schema/50x-*.sql                  # admin_import_questions (+ optional answer-fit check) in the schema copy
├── migrations/00039_admin_import_questions.sql
└── tests/database/84-admin-import-questions.test.sql
```

### Pattern 1: Patch parse, then validate the merged row
**What:** The import reads each row as a *patch*: every key optional except `external_id`, each present value type-checked (same codecs, same `null_value`/`forbidden_key`/`uuid_reference`/`invalid_locale` codes), and `#CLEAR` accepted where D-05 allows it. After matching by `(kind, external_id)` and merging with the stored row, the **merged** item goes through `InterchangeCategorySchema`/`InterchangeQuestionSchema` (type and category required, choice preflight, selection bounds). Its issues are mapped back to the row and column that supplied the offending key, or to the row alone when the key came from the stored row.
**When:** Always for the Admin import. Document mode (`parseQuestionInterchange`) stays as it is for dev-seed and for export canonicalisation.
**Why:** Today a CSV with only `external_id, kind, format_version, name.sv` is refused with `invalid_type` on `type`/`category` [VERIFIED: `QuestionObjectSchema` has required `type` and `category`]. IO-04 says it must update `name.sv` only.
**Build the patch schemas from the document schemas** (`.partial()` on the strict objects, `external_id` kept required) so a key added to the format reaches both. Note that `superRefine` preflights do not survive `.partial()`. Build from `QuestionObjectSchema`, not from the refined `InterchangeQuestionSchema`, which is not exported today.

### Pattern 2: Merge rules (one function, used by browser and server)
| Field | Patch value | Merged |
|-------|-------------|--------|
| absent / empty cell | — | stored value (notice `emptyOverStored` when stored is non-empty and the column was present) |
| `name`/`short_name`/`info` | `{loc: text}` | stored ∪ given per locale; `{loc: '#CLEAR'}` deletes that locale; whole field `'#CLEAR'` → `null` (not for `name`) |
| `custom_data`, `settings` | object | shallow key-wise merge (`{...stored, ...given}`), the semantics of `merge_question_custom_data`; no token (D-05) |
| `choices` cell | array | **structure** from the cell (ids, order, `normalizableValue`). Each choice's `label` merged per locale with the stored choice of the same id (`JSON.stringify(id)` identity, so `1` ≠ `"1"`); a cell without `label` keeps the stored label |
| `choices.<id>.label.<loc>` | text | merged into the effective choice with that id. An id neither stored nor in this row's cell → `unknown_choice_id`. The same path set by the cell and the column to different values → `conflicting_value` |
| `color`, `subtype`, scope lists, `allow_open`, `required`, `election_rounds`, `entity_type` | value | replaced; `'#CLEAR'` → `null` (scope `null` = all) |
| `sort_order` | number | written as given (D-04); empty on create → `keyAfter(lastKeyInCategory)` in file order; on update keeps the stored key |
| `draft` | boolean | create: `true` unless `false` **and** ready (else `not_ready` error); update: ignored (+ `draftIgnored` notice when it differs) |
| `type`, `category`, `category_type`, `external_id` | value | replaced (type/category changes go through semantic diff); no token (`clear_required`) |

**Commit items carry only what changes:** for an update, `external_id` plus every column whose merged value differs (deep-equal) from the stored one. A localized field is sent whole (merged), because `bulk_import` replaces the column. This keeps `validate_question_type_change` from re-scanning answers for rows whose `type`/`choices`/bounds are unchanged (PITFALLS 10).

### Pattern 3: "No change" is a canonical comparison
Compare merged against stored in **canonical** form: drop empty translations, treat `null` and absent the same, compare JSON objects by deep equality regardless of key order, and compare arrays in order (choices order is meaningful). Use the stored row after `questionInterchangeFromStoredRows` (already canonical) as the comparison base, so export → import is a no-op by construction. Test it for each expansion setting × each question type in `fixtures/allQuestionTypes.v1.json`, plus a row whose `custom_data` carries a job key (`infoSections`) the file omits.

### Pattern 4: The clear token
- **Literal:** `#CLEAR`, exact and case-sensitive. The same string in every carrier: a CSV/XLSX cell holding exactly `#CLEAR`, a JSON string value (`"info": "#CLEAR"`, `"info": {"sv": "#CLEAR"}`, `"color": "#CLEAR"`). In a JSON-codec cell (`color`, scope lists) it is checked **before** `JSON.parse`. [ASSUMED: Excel, LibreOffice and Google Sheets keep `#CLEAR` as text. It is not one of Excel's error literals (`#N/A`, `#VALUE!`, `#REF!`, `#DIV/0!`, `#NUM!`, `#NAME?`, `#NULL!`, `#SPILL!`, `#CALC!` …) and does not start with a formula character]
- **Near misses are errors, not text:** `#clear`, ` #CLEAR`, `#CLEAR ` → `near_clear_token`, so a typo never stores "#clear" as a question text.
- **Scope:** allowed on `short_name`, `info`, `color`, `subtype`, `elections`, `constituencies`, `election_rounds`, `entity_type`, `allow_open`, `required`, single locales of `name`/`short_name`/`info`, and `choices.<id>.label.<loc>`. Refused with `clear_not_allowed` inside `custom_data`/`settings`/`choices` structure, and with `clear_required` on `name` as a whole, `type`, `category`, `category_type`, `external_id`, `draft` and `sort_order`. A locale clear that leaves a **published** row not ready (readiness) is `clear_required` for that locale.
- **Document mode** (dev-seed, a JSON backup loaded whole) refuses the token with `clear_not_allowed`: a whole document has nothing to clear.
- **Escaping a real `#CLEAR` value:** a stored text equal to the token is exported as `'#CLEAR`, by the same escape as formula neutralisation (Pattern 5), so it round-trips.
- **Version:** additive v1. Document it in the format's docs (CLOSE-03 owner: 248, but the TSDoc of the codec carries it now).

### Pattern 5: Formula neutralisation as a bijective table-form escape
**Write:** a text cell matching `/^'*[=+\-@\t\r]/` or `/^'*#CLEAR$/` gets one leading `'`. **Read:** a cell matching `/^'+[=+\-@\t\r]/` or `/^'+#CLEAR$/` loses one leading `'`. Every other cell is untouched. The rule is a bijection, so export → import stays a no-op, including texts that already start with `'`. Apply it to text cells: localized columns, `external_id`, `category`, `subtype`, dotted text columns. Number-codec cells (`sort_order`, `normalizableValue`, `format_version`) are skipped: they only ever hold `NUMBER_PATTERN` numbers, which Excel reads as numbers and not as formulas. JSON cells start with `{`, `[`, `"` or a digit. Put the rule **in `flattenQuestionTable`/`unflattenQuestionTable`**, so CSV, XLSX and dev-seed's `.csv` loader share it. [CITED: owasp.org/www-community/attacks/CSV_Injection: the trigger characters `=`, `+`, `-`, `@`, tab, CR and the `'` prefix] [ASSUMED: Excel shows and saves a CSV cell `'=x` with its apostrophe, so the round trip holds]

### Pattern 6: Commit wrapper RPC (D-12, D-13, IO-07)
```sql
-- Source: modelled on admin_reorder_questions (505-question-rpcs.sql), which locks, checks and refuses before any write
CREATE OR REPLACE FUNCTION public.admin_import_questions (p_project_id uuid, p_data jsonb, p_versions jsonb)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'admin_import_questions: not allowed' USING ERRCODE = '42501';
  END IF;
  -- 22023: p_data has a key other than question_categories / questions; an item carries project_id, id,
  --        image or updated_at; a question's category is not {"external_id": text}; a scope ref is not {"external_id": text}
  -- lock: SELECT ... FROM question_categories / questions WHERE project_id = p_project_id ORDER BY id FOR UPDATE
  -- OV007: an entry of p_versions names a row whose updated_at differs, or a create (updated_at null) whose external_id exists
  -- then: stamp project_id = p_project_id on every item and RETURN public.bulk_import(<stamped>)
END $$;
REVOKE ALL ON FUNCTION public.admin_import_questions (uuid, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_import_questions (uuid, jsonb, jsonb) TO authenticated;
```
Comparing `updated_at` happens in SQL as `timestamptz` from the exact PostgREST string (never via JS `Date`; 103-questions.sql:96). Because the TS merge used exactly those versions, the merge equals one computed inside the transaction. **Evidence shape:** per touched row `{ kind, external_id, updated_at | null }`. That is readable in the 409 (it says which rows changed, for `commit.stale`'s `{count}`) and cheaper than a digest. Reuse OV007, which the writer already maps to `changed`.

### Pattern 7: Writer additions (named, so 246's methods stay untouched)
- `readQuestionInterchangeRows()`: categories and questions with every `StoredQuestionCategoryRow`/`StoredQuestionRow` column plus `updated_at`. `image` is read only to count it (or select `image IS NOT NULL` through a computed column; PostgREST cannot alias an expression, so select `image` and drop it after counting). Uses `scopedFrom` and `fetchAllRows`, with a strict zod row schema.
- Election and constituency id ↔ external id maps (`scopeChoices.server.ts` reads names; extend it or add a read).
- `importQuestions(items, versions)` → `{ type: 'imported', created, updated } | 'changed' (OV007) | 'answers' (OV012) | 'invalid' (P0001/23514/22023) | 'forbidden' (42501) | 'failure'`, logging the SQLSTATE only.

### Pattern 8: Programmatic action calls from the dialog
The page already posts to named actions with `fetch` + `deserialize` and then `invalidateAll()` (`+page.svelte:283-348`) [VERIFIED: codebase]. The dialog does the same for `?/checkImport` and `?/commitImport` (FormData with one `payload` field holding JSON) and keeps its own step state. It never navigates.

### Anti-Patterns to Avoid
- **Calling `bulk_import` with parsed rows:** whole-column overwrite wipes locales and job keys (PITFALLS 4).
- **Running the document parse on an update row:** refuses IO-04's partial files (Pattern 1).
- **Sending the raw file (or XLSX bytes) to the server:** puts parsing on the server and blows the body limit. Send the normalised patch.
- **A second merge implementation on the server:** the planner is one pure module imported by both sides.
- **Re-deriving answer meaning in the browser from counts alone:** counts say "answered", not "would break" (Open Question 1).
- **Comparing `updated_at` through `Date`:** false OV007 (millisecond truncation).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| CSV parse/write | `split(',')` | `readCsv`/`writeCsv` (app-shared) | Quotes, multiline `info`, BOM, `;` already handled and tested |
| XLSX | A zip/XML reader | `read-excel-file` / `write-excel-file` (pinned) | OOXML shared strings, styles, dates; never npm `xlsx` |
| Schema validation | Manual checks | zod patch schemas derived from the interchange schemas + `issuesFromZod` | One code vocabulary, row/column mapping exists |
| Semantic change detection | A new diff | `semanticDiff` via `rowToFormModel(mergedEditorRow)` | Same wording as the editor's D1 (D-07) |
| Readiness | New checks | `questionReadiness`/`categoryReadiness` + `readinessMessages` | D-02/D-03 say "the same checks" |
| Order keys | Integer renumbering | `orderKeys` (`keyAfter`/last-in-category) | 246 D-06 rule; fractional keys |
| Version check | Read-then-write in the action | Row locks + `updated_at` compare inside the wrapper RPC | Only a transaction closes the race |
| Answer-breaking checks | JS replicas of `validate_answer_value` | The database (trigger at commit; optional STABLE check RPC for the preview) | The client never sees answer values |

**Closest external id** is the one small algorithm to write: optimal string alignment distance (Levenshtein plus adjacent transposition), case-insensitive, over the project's category external ids. Suggest only when the distance is ≤ max(2, ⌊len/4⌋). Otherwise `autoCategoryNoMatch`. About 25 lines, and a dependency is not worth it. [ASSUMED: threshold; tune with the fixture typos `econmy`/`economy`]

## Runtime State Inventory

Not a rename or migration phase. One schema addition (a new function), no data migration.
- Stored data: none changed by the phase itself. Imports write `question_categories`/`questions` rows at run time only.
- Live service config: none.
- OS-registered state: none.
- Secrets/env vars: none new. **`BODY_SIZE_LIMIT`** (adapter-node, default 512 KB; not set in `infra/modules/frontend-service/task-environment.json`) bounds the check and commit posts (Pitfall 2).
- Build artifacts: `packages/supabase-types` regenerated after the migration (`yarn db:types`); `translationKey.ts` regenerated after the catalogue.

## Common Pitfalls

### Pitfall 1: The document schema refuses partial update rows
See Pattern 1. Warning sign: a test that imports a CSV without a `type` column fails with `invalid_type`.

### Pitfall 2: The production request-body limit is 512 KB, and E2E never sees it
**What goes wrong:** adapter-node refuses bodies over `BODY_SIZE_LIMIT`, which defaults to 512K and is not set by the deployment (`infra/check-proxy-sigterm.sh` comment; `task-environment.json` has no entry) [VERIFIED: codebase]. A translator file updating `info` in 7 locales for 200 questions is about 0.7 MB of patch. The UI-SPEC allows 5 MB files. E2E runs against the Vite dev server, which does not apply the adapter's limit [ASSUMED], so the failure would appear only in production.
**How to avoid:** post only the **patch** (changed rows and keys; unchanged rows are not needed by the server, which re-reads them), as compact JSON. Measure the serialised payload in the browser before posting. Over a fixed budget (for example 480 000 bytes), stop with a localised message ("too many changes for one import; split the file"). That needs one more key beyond the UI-SPEC (Open Question 2), or reuse `file.tooLarge` with the byte budget. Unit-test the guard. Alternatively, raise `BODY_SIZE_LIMIT` in `task-environment.json`: an infra change affecting every route, which needs an operator decision.

### Pitfall 3: Imported rows can break the voter app without any database refusal
246 Pitfall 1: number `min === max`, an ordinal scale with all values equal, or a missing ordinal value makes `@openvaa/data` throw. Neither the database nor the interchange preflight refuses them [VERIFIED: 246-RESEARCH; `choiceIssues` checks presence of `normalizableValue` only]. An import that updates a **published** question keeps it published (D-01), so this lands on voters at once. **Extract** the voter-safety subset of `validateQuestionModel` (`rangeEmpty`, `scaleFlat`, `choiceValueMissing`, `minAboveMax`, `rankingIdsNotText`) into one function used by the editor and the planner. Run it on every created or updated question, draft or not. Do not run the editor-only rules (`FORM_ENTITY_TYPES` limits `entity_type` to candidate/organization, while the format allows `faction`/`alliance`; `nameMissing` for drafts).

### Pitfall 4: `bulk_import` replaces jsonb columns and ignores versions
Covered by Patterns 2 and 6. Also: `merge_question_custom_data` (admin jobs) bumps `updated_at`, so a job finishing during a preview correctly turns the commit stale and does not silently lose its keys.

### Pitfall 5: Spurious "changes" on an unchanged re-import
Sources: stored `{}` vs absent; stored empty translations (`{"en": ""}`), which the export canonicalises away; key order inside `custom_data`; a plain-string choice label (allowed by `AdminChoiceSchema`) vs a locale map; numeric vs string choice ids after a CSV cell (JSON keeps the type, a dotted column header does not, so match choice columns by `String(id)` and keep the type from the stored or cell choice); `[]` vs `null` scope lists (export keeps `[]`). Compare canonically (Pattern 3) and test every case.

### Pitfall 6: Dotted-path ambiguity
Choice ids may contain `.` (any non-blank string is valid). Parse choice columns **from the right**: `^choices\.(.+)\.label\.([^.]+)$` and `^choices\.(.+)\.normalizableValue$`, since locales contain no dot. When two of one question's choice ids have the same `String()` form (`1` and `"1"`), keep that question's choices in the JSON cell only and refuse dotted columns for it (`conflicting_value`). In **All** mode, expand object keys only, never into arrays (`infoSections` stays a JSON cell). Keep a `custom_data`/`settings` key containing `.` in the JSON cell. The header is the union over questions. An empty cell for a choice id the row lacks is not an error (D-18), so `ragged_row`/`unknown_column` checks must accept every `choices.*`, `custom_data.*`, `settings.*` and `color.*` header.

### Pitfall 7: Spreadsheet coercion of ids and numbers
Excel turns `007` into `7`, long digit ids into `1.23E+15`, and `1-2` into a date [ASSUMED: long-standing Excel behaviour, MEDIUM]. Notices: `digitsId` (digits-only id that matches a stored id except for leading zeros), plus a notice or error for a scientific-notation id (`^\d(\.\d+)?E\+\d+$`). In XLSX, write every cell as `type: String`. On read, convert numbers and booleans with `String()` and turn a `Date` into an `invalid_value` error on that cell, never a silent ISO string.

### Pitfall 8: Decimal commas and fractional order keys
Nordic Excel re-saves `0.5` as `0,5`. A `,`-delimited file reads `0,5` as two cells (`ragged_row`), so a decimal comma is only reachable in a `;`-delimited file. Accept `^-?\d+,\d+$` in **number** codecs only (`sort_order`, `normalizableValue`) **when the file's delimiter is `;`**, with the `decimalComma` notice. `orderKeys` produces fractional keys such as `2.5`, which a fi-locale Excel may read as a date (2 May) and save back as `2.5.2026` → `invalid_number` error [ASSUMED]. The error is visible, not silent. XLSX (typed strings) avoids it. Mention it in the CSV hint or docs.

### Pitfall 9: Comma CSV in Nordic Excel, and tab files
Excel opens a `.csv` by double-click with the OS list separator. Under fi/sv/da/et/fr regional settings that is `;`, so a comma file lands in one column [ASSUMED: long-standing Excel behaviour, MEDIUM]. Adding `sep=,` as a first line is known to make Excel ignore the BOM, so don't. Options: keep `,` and steer Excel users to XLSX (the UI-SPEC makes XLSX the default once it lands), or offer a `;` choice. The **reader** handles both. Separately, the UI-SPEC has `file.separatorTab`, but `readCsv` only detects `,` and `;` [VERIFIED: `DELIMITERS = [',', ';']`]. Either add `\t` to the detection (a UTF-8 TSV from Google Sheets would then read; Excel's "Text (Tab delimited)" is not UTF-8 and stays `not_utf8`) or drop the key. Recommend adding it: a small change with a test.

### Pitfall 10: XLSX reader defaults
`readSheet` trims text by default. Pass `trim: false` or multiline `info` with leading or trailing whitespace stops round-tripping [CITED: read-excel-file README "Strings"]. Formula cells return their cached value, or empty when there is none [CITED: README "Formulas"]. Both libraries spawn `blob:` Web Workers. That is fine without a CSP (none is set: no `Content-Security-Policy` / `worker-src` anywhere in `apps/frontend/src`, `kit.config.js` or `infra`) [VERIFIED: grep]. jsdom has no `Worker`, so unit tests use `{ worker: false }` or the `/universal-single-thread` entries. Only `/browser` is imported in app code, and only through `await import(...)` inside the XLSX branch, never at module top level. Check with `measure.mjs` that no voter chunk and no admin route's initial chunk contains them. Zip bombs: a 5 MB `.xlsx` can inflate a lot, but in the browser only (self-DoS). Keep the 5 MB cap.

### Pitfall 11: E2E isolation in `admin-questions`
The spec owns only `test-e2e-admin-questions-` rows, every category a draft. It publishes a question only inside a draft category, and runs in `PERM_CHAIN_ANCHOR` before voter specs [VERIFIED: playwright config, spec header]. Therefore: import fixtures name only owned external ids, and auto-created categories in fixtures carry the prefix (so pre-clear removes them). Test D-02's `draft:false` publish **inside a draft category** (`newPublished` with `whenCategory`). Prove D-03's category publish with a category that holds only draft questions, or in unit tests only. Never import onto base rows except unchanged (no-op) and acknowledgement-only previews that are not committed. Answers cannot be written to owned draft questions (OV011, 246 Pitfall 2), so the D-07 acknowledgement E2E previews a change to an **answered base question** and asserts Import changes is disabled until ticked, then cancels. The all-or-nothing proof belongs in pgTAP, with a unit test of the commit action's refusal mapping.

### Pitfall 12: Message parameters do not match the issue params
The UI-SPEC's messages use `{id}`, `{count}`/`{expected}`, while the issues carry `params.external_id` (`duplicate_external_id`, `duplicate_reference`), `params.expected`/`params.actual` (`ragged_row`) and `params.id` (`unresolved_reference`) [VERIFIED: codebase]. `importMessages.ts` maps params explicitly per code. Add the unit test that fails when a code lacks a message (UI-SPEC).

### Pitfall 13: Semantic set drift between preview and commit
Answers arrive without bumping the question's `updated_at`, so the version check does not see a newly answered question. The commit action re-reads the counts, re-runs `semanticDiff` with `needsConfirmation`, and answers `stale` when the set differs from the acknowledged external ids (D-07). The database still refuses any change that actually breaks an answer (OV012) inside the transaction.

### Pitfall 14: Migration number and coordination
Next free: `00039` (HEAD has `00038_question_order_keys_finite.sql`; CONTEXT's "after 00037" is outdated) and pgTAP `84`. `origin/feat/voter-production-readiness` ends at `00027_public_branding.sql` (collides with our `00027`, already recorded). `origin/feat/multi-tenant-foundations` holds `00029–00032`. `origin/akita-ship-wip` holds `00029–00032` (already restacked under). Re-check before the phase closes [VERIFIED: `git ls-tree` 2026-12-15].

## Code Examples

### Lazy XLSX read (XLSX plan)
```typescript
// Source: read-excel-file@9.3.25 README ("read-excel-file/browser", "Strings", "Workers")
export async function readXlsxRows(file: File): Promise<Array<Array<string>>> {
  const { readSheet } = await import('read-excel-file/browser');
  const rows = await readSheet(file, { trim: false });
  return rows.map((row) => row.map((cell) => (cell === null || cell === undefined ? '' : cellText(cell))));
}
// cellText: string as is; number/boolean via String(); Date -> mark the cell for an invalid_value issue
```

### Lazy XLSX write (XLSX plan)
```typescript
// Source: write-excel-file@4.1.8 README ("write-excel-file/browser", "Cell Type", "Sheet Options")
export async function xlsxBlob(rows: ReadonlyArray<ReadonlyArray<string>>): Promise<Blob> {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const data = rows.map((row) => row.map((value) => ({ value, type: String })));
  return writeExcelFile(data, { sheet: 'questions', stickyRowsCount: 1 }).toBlob();
}
```

### Bijective cell escape
```typescript
// Source: OWASP CSV Injection guidance; rule designed here so export -> import is the identity
const NEEDS_ESCAPE = /^'*(?:[=+\-@\t\r]|#CLEAR$)/;
const ESCAPED = /^'+(?:[=+\-@\t\r]|#CLEAR$)/;
export const neutraliseCell = (text: string) => (NEEDS_ESCAPE.test(text) ? `'${text}` : text);
export const restoreCell = (text: string) => (ESCAPED.test(text) ? text.slice(1) : text);
```

### Programmatic action call (existing page pattern)
```typescript
// Source: apps/frontend/src/routes/admin/(protected)/questions/+page.svelte (deserialize + invalidateAll)
const body = new FormData();
body.set('payload', JSON.stringify({ patch, evidence, acknowledged }));
const result = deserialize(await (await fetch('?/commitImport', { method: 'POST', body })).text());
if (result.type === 'success') await invalidateAll();
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `import readXlsxFile from 'read-excel-file'` | `import { readSheet } from 'read-excel-file/browser'` (workers) | read-excel-file 7.x–9.x (2026) | Use the subpath entry and named export |
| `writeXlsxFile(data, { fileName })` | `writeExcelFile(data, opts).toBlob()` / `.toFile(name)` from `write-excel-file/browser` | write-excel-file 3.x–4.x | Returns an object with `toXxx()` methods |
| npm `xlsx` 0.18.5 | Not usable (CVE-2023-30533, CVE-2024-22363; fixes only on SheetJS CDN) | 2023–2024 | Out of scope by ruling |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `#CLEAR` stays text in Excel, LibreOffice and Google Sheets | Pattern 4 | Token unusable from a spreadsheet; pick another literal (`[CLEAR]`) |
| A2 | Excel keeps a CSV cell `'=x` verbatim (shown and saved with the apostrophe) | Pattern 5 | Neutralised cells lose the apostrophe on re-save; the formula would re-arm |
| A3 | The Vite dev server applies no 512 KB body limit, so E2E cannot catch Pitfall 2 | Pitfall 2 | If it does apply, E2E would catch large posts; the guard is still needed |
| A4 | Excel under Nordic regional settings opens a comma CSV in one column; `sep=` drops BOM handling | Pitfall 9 | UX only; the reader is unaffected |
| A5 | fi-locale Excel can turn `2.5` into a date on open | Pitfall 8 | Visible `invalid_number` errors only, never silent |
| A6 | Edit-distance threshold max(2, ⌊len/4⌋) gives useful suggestions | Don't Hand-Roll | Too many or too few "did you mean" hints |
| A7 | `read-excel-file`/`write-excel-file` package names (from the milestone's STACK research, not from Context7 or official docs in this session) | Standard Stack | Planner gates the install behind a human-verify checkpoint |

## Open Questions (RESOLVED)

1. **How does the server check report "rows the database would refuse" for answer-breaking changes (D-08) without a dry run (D7)?**
   - What we know: the browser and server have answer **counts** only. Whether a change breaks an answer depends on the answer values (`validate_question_type_change` calls `validate_answer_value` and `multiple_choice_selection_fits`) [VERIFIED: 105-answers.sql]. A refusal at commit names no row.
   - Recommendation: add a **read-only** `STABLE SECURITY INVOKER` function in the same migration, e.g. `admin_question_answers_fit(p_project_id, p_questions jsonb)`, which returns for each `{external_id, type, choices, custom_data}` whether every stored answer still fits. Refactor the trigger's per-answer test into a `private` helper both call (pgTAP 81 guards the trigger's behaviour). It writes nothing, so it is not D7's "rolled-back dry run". This is still an interpretation of D7 and needs an operator nod. Without it, `refused_answers` cannot be shown per row and `commit.refusedAnswers`' "Check the file again to see which rows" cannot be honoured.
   - RESOLVED: operator ruling D-19 (247-CONTEXT.md) accepts the read-only fits check; plan 247-07 adds the function and the shared `private` helper.
2. **The 512 KB body limit (Pitfall 2):** a payload guard with a new message key, or raising `BODY_SIZE_LIMIT` in infra? Recommendation: the guard, with one new key (`file.tooManyChanges`, 7 locales). It is a UI-SPEC addition, recorded in the plan.
   - RESOLVED: operator ruling D-20 (247-CONTEXT.md) raises `BODY_SIZE_LIMIT` instead; plan 247-01 sets it in every production surface. No UI guard and no `file.tooManyChanges` key.
3. **CSV delimiter for Nordic users (Pitfall 9):** keep `,` (UI-SPEC as approved) and rely on XLSX as the default once IO-08 lands? Recommendation: yes. Add `\t` detection to the reader so `file.separatorTab` is reachable.
   - RESOLVED: plan 247-02 adds tab detection to the CSV reader; the export keeps `,`.
4. **Choices cell content under Default expansion:** with labels moved to dotted columns, does the `choices` cell keep `label` objects? Recommendation: under Default and All, the cell holds `[{id, normalizableValue?}]` without labels. A choice in a cell without `label` takes the stored label (update) or `{}` plus the dotted columns (create). The patch schema makes `label` optional; the merged item must have one (the schema requires it). Under None, the cell holds full labels.
   - RESOLVED: plan 247-03 implements the recommendation (label-less choices cell under Default and All, full labels under None; optional `label` in the patch schema, required on the merged item).
5. **STATE.md says the last full run is `245-full`.** It is `246-full` (1114). The planner should baseline on `246-full` and fix STATE.md in its first plan.
   - RESOLVED: plan 247-01 records `246-full` (1114) as the phase baseline and corrects STATE.md.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, tests | ✓ | v24.21.0 | — |
| Yarn | workspaces | ✓ | 4.18.1 | — |
| Docker + Supabase CLI | db reset, pgTAP, E2E | ✓ (daemon started by `openvaa-stack-up`) | Docker 29.9.3 | — |
| `openvaa-stack-up` | stack start in this box | ✓ | — | — |
| npm registry | XLSX plan install | ✓ | — | — |
| `api.npmjs.org` (download stats) | audit only | ✗ (proxy 403) | — | Not needed |

**Missing dependencies with no fallback:** none.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest 5 (unit; jsdom + `expectNoAxeViolations` for components); pgTAP via `supabase test db`; Playwright via `tests/scripts/e2e-run.sh` through the phase's hold script |
| Config file | `apps/frontend/vitest.config.ts`; `packages/app-shared` and `packages/dev-seed` vitest defaults; `tests/playwright.config.ts` |
| Quick run command | `cd packages/app-shared && npx vitest run src/data/interchange src/utils/csv.test.ts` and `cd apps/frontend && npx vitest run src/lib/admin/questions/import "src/routes/admin/(protected)/questions" src/lib/api/adapters/supabase/adminWriter` |
| Full suite command | `yarn test:unit`; pgTAP `yarn workspace @openvaa/supabase test:db supabase/tests/database/84-admin-import-questions.test.sql` (held); full E2E `$HOLD 247-full` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| IO-01 (kept) | v1 documents and dev-seed `.csv`/`.json` still load; token refused in document mode | unit | `cd packages/dev-seed && npx vitest run tests/cli/resolve-template.test.ts`; `cd packages/app-shared && npx vitest run src/data/interchange` | ✅ extend |
| IO-02 | export → import is a no-op for JSON and for CSV × {default, all, none} × every question type, incl. job keys in `custom_data` | unit (property over fixture) + e2e | `npx vitest run src/lib/admin/questions/import/planQuestionImport.test.ts`; `--project admin-questions` | ❌ W0 |
| IO-03 | BOM + `;` + decimal comma fixture reads; neutralise/restore bijection; tab detection | unit + e2e | `cd packages/app-shared && npx vitest run src/utils/csv.test.ts src/data/interchange/questionInterchangeTable.test.ts` | ✅ extend |
| IO-04 | partial file updates one locale; job keys kept; `#CLEAR` clears; empty-over-stored notice | unit + e2e | planner tests; `--project admin-questions` | ❌ W0 |
| IO-05 | missing category → draft auto-category in the same call; closest id; rollback leaves none | unit + pgTAP + e2e | `closestExternalId.test.ts`; pgTAP 84 (held) | ❌ W0 |
| IO-06 | sections, counts, errors with row and column; commit disabled reasons; nothing written before commit | component (jsdom + axe) + e2e | `npx vitest run src/lib/admin/questions/import/components` | ❌ W0 |
| IO-07 | action re-parses and re-plans; RPC: 42501, collection whitelist, `project_id`/uuid refusal, OV007 stale, all-or-nothing | unit (actions) + pgTAP | route `page.server.test.ts`; pgTAP 84 | ❌ W0 |
| IO-08 | XLSX write → read round trip (`worker: false` in jsdom/Node); lazy import absent from initial chunks | unit + e2e + bundle measure | `npx vitest run src/lib/admin/questions/import/xlsx.test.ts`; `measure.mjs` | ❌ W0 |
| D-07/D-12 | semantic set drift → stale; version drift → stale; acknowledgement reset on rebuild | unit + e2e | planner and action tests; E2E stale via fixture write between check and commit | ❌ W0 |
| a11y | Export dialog, Step 1, full preview, stale banner, result in light and dark | e2e + unit | `--project admin-questions` | ✅ extend |

### Sampling Rate
- **Per task commit:** the quick run command for the touched package.
- **Per plan:** pgTAP for touched tests (held); the gates line (`yarn db:lint:sql && yarn check:schema-equivalence && yarn assert:migrations-frozen && yarn assert:rpc-nullability && yarn assert:project-scoped-queries && yarn assert:i18n-catalog-namespaces && yarn assert:admin-kit-markup && yarn assert:comment-hygiene && yarn assert:a11y-scan-wiring`); one targeted run per affected project: `admin-questions` always. Plans that touch the table codec or dev-seed paths also run the dev-seed unit tests. No voter project is affected unless `@openvaa/data` or readers change (they should not).
- **Phase gate:** one complete, non-void full run (`247-full`) judged against `246-full` (1114) plus the summed per-plan deltas, `project-pins.mjs` ADDED titles exactly this phase's.

### Wave 0 Gaps
- [ ] `.planning/.../247-question-import-and-export/scripts/` copied from 246's (`e2e-hold.sh` with 247 paths, `project-pins.mjs`, `measure.mjs`, `applied-gate.sh`) and the `246-full` baseline recorded
- [ ] `packages/app-shared/src/data/interchange/parseQuestionImport.test.ts`, fixtures (`nordicExcel.csv`, multiline, `007`, formula, dotted, token)
- [ ] `apps/frontend/src/lib/admin/questions/import/*.test.ts` (planner, merge, fieldChanges, closest id, safety, messages)
- [ ] `apps/supabase/supabase/tests/database/84-admin-import-questions.test.sql`
- [ ] Component tests for the five components; route action tests

## Security Domain

### Applicable ASVS Categories (L1)

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (existing session) | — |
| V3 Session Management | no | — |
| V4 Access Control | yes | `adminFormAction` gate (401/403); RPC `user_can(..., 'project.edit_questions')` 42501; RLS on both tables; project from the adapter (`PUBLIC_PROJECT_ID`), never from the file |
| V5 Input Validation | yes | zod patch schemas from app-shared, re-run server-side; strict objects (`unknown_key`, `forbidden_key`); uuid references refused; size, row and body caps; RPC shape checks (22023) |
| V6 Cryptography | no | — |
| V7 Error Handling and Logging | yes | Refusals mapped to keys by SQLSTATE; no DB text or candidate ids to the page; log SQLSTATE only |
| V12 Files and Resources | yes | Browser-only parse; type/extension allow-list; 5 MB / 5,000 rows; XLSX parsed client-side only; no server zip/XML parser |
| V14 Configuration | yes | Exact dependency pins; age gate; `enableScripts: false` |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| CSV/formula injection in exports (T-244-15) | Tampering / Elevation on the admin's machine | Bijective `'` escape of `= + - @ \t \r`-leading text cells; XLSX cells typed String |
| Cross-project write via `project_id` or uuid refs in the file | Elevation | Format refuses `project_id` (`forbidden_key`) and uuid refs (`uuid_reference`); RPC refuses both and stamps `p_project_id`; `validate_question_category_project` trigger |
| Writing other collections through `bulk_import` | Elevation | RPC whitelists `question_categories` and `questions` |
| TOCTOU between preview and commit | Tampering | Versions compared under `FOR UPDATE` locks in the RPC (OV007); semantic set re-checked |
| Breaking stored answers | Tampering / Integrity | Acknowledgement (D-07); `validate_question_type_change` OV012 in the transaction |
| Publishing an unready or voter-breaking question | Integrity / DoS of the voter app | Readiness (D-02/D-03) + voter-safety rules (Pitfall 3) on every create and update |
| Oversized uploads / zip bombs | DoS | Browser caps before parse; server body limit; payload budget guard (Pitfall 2) |
| Information disclosure in errors | Information disclosure | Key-only messages, no raw DB text, no candidate names |
| Malicious dependency | Tampering | Exact pins, age gate, no install scripts, lazy browser-only import, slopcheck OK |

No high-severity open threat remains once Patterns 5 and 6 and Pitfalls 2 and 3 are implemented. The phase blocks on high.

## Sources

### Primary (HIGH confidence)
- Codebase on `feat/admin-content-editing` (HEAD `cdf648afe`): `packages/app-shared/src/data/interchange/*`, `utils/csv.ts`, `data/schemas/questionAdmin.schema.ts`; `apps/supabase/supabase/schema/{103-questions,105-answers,501-bulk-operations,505-question-rpcs}.sql`; `migrations/`, `migrations.manifest.json`, `tests/database/`; `apps/frontend/src/lib/admin/questions/*`; `supabaseAdminWriter.ts`; `requireAdminAction.ts`; `routes/admin/(protected)/questions/+page.server.ts` and `+page.svelte`; `tests/playwright.config.ts`, `tests/tests/specs/admin/admin-questions.spec.ts`; `.yarnrc.yml`; `.github/workflows/main.yaml` (dependency-audit); `infra/modules/frontend-service/task-environment.json`
- npm registry (2026-12-15): `read-excel-file`, `write-excel-file`, `saxen`, `fflate`, `worker-f`, `unzipper-esm`, `archiver-node`: versions, publish times, licences, dependencies, exports, scripts; READMEs of `read-excel-file@9.3.25` and `write-excel-file@4.1.8`
- Scratch install + esbuild bundle measurement of the `/browser` entries; `npm audit` of the scratch tree; `slopcheck install -e npm`
- `git ls-tree` of `origin/feat/voter-production-readiness`, `origin/feat/multi-tenant-foundations`, `origin/akita-ship-wip` migrations

### Secondary (MEDIUM confidence)
- `.planning/workstreams/admin-content/research/{STACK,PITFALLS}.md` (2026-12-12); 244/245/246 phase records (246-RESEARCH Pitfalls 1–2, 246-18-SUMMARY)
- OWASP CSV Injection (cited in PITFALLS.md; trigger characters and `'` prefix)

### Tertiary (LOW confidence)
- Excel CSV behaviour under Nordic regional settings, `sep=` and BOM interaction, date coercion of `2.5` (training knowledge; A2, A4, A5)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH: existing modules read directly; XLSX facts from the registry and a measured bundle.
- Architecture: HIGH for the constraints (schema strictness, `bulk_import` semantics, version guard scope, body limit). MEDIUM for the recommended split (wrapper RPC + shared planner) as the best fit.
- Pitfalls: HIGH for codebase-derived ones (1–6, 10–14). MEDIUM for Excel behaviours (7–9).

**Research date:** 2026-12-15
**Valid until:** 2026-12-22 for the XLSX version pins (fast-moving packages, rolling 7-day gate); 30 days for the rest.
