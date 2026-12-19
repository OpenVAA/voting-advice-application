# Phase 247: Question Import and Export - Context

**Gathered:** 2026-12-15
**Status:** Ready for planning

<domain>
## Phase Boundary

An admin exports a project's question categories and questions as JSON (lossless) and as CSV (XLSX as the final, separable plan), and imports such a file back by external id. Before anything is written, the admin sees a preview of what will be created, updated and left alone, every field-level change, every error and every notice. The commit is one all-or-nothing transaction. Requirements IO-02 to IO-08. The format, the table form, the CSV reader and writer, `bulk_import`'s link keys and the dev-seed loader exist already (Phase 244). The questions list, the categories, the writer and the editor's helpers exist already (Phases 245 and 246).

Not in this phase: deleting through import, partial import, in-grid editing, a rolled-back server dry run (D7), an audit trail (D3).

</domain>

<decisions>
## Implementation Decisions

### Carried forward (not re-discussed)
- Operator rulings D2 (CSV + JSON; XLSX as the final, separable plan, never npm `xlsx`; `read-excel-file` + `write-excel-file` with exact pins, browser only, lazy-loaded), D5 (choices in one JSON cell), D7 (no rolled-back server dry run; preview built in the browser, re-validated on the server; commit is one `bulk_import` transaction, refusals localised). D6 is **amended** by D-02 and D-03 below.
- An empty cell or an absent column is "unchanged". Localized fields and `custom_data` are merged with the stored row, never replaced whole (IO-04).
- Format v1 refuses `image` (`forbidden_key`), so exports leave images out (see D-17). Import never touches stored images.
- Phase 247 owes an `invalid_number` message in its import catalogue (`adminApp.import.json`; 246-03, 246-18).
- Migrations append after `00037`; re-check both coordination branches' `migrations/` before the phase closes. `origin/feat/multi-tenant-foundations` collides on 00029–00032 and pgTAP 80–89 (pre-246, an operator merge-order item).

### Status and order on import
- **D-01 — `draft` cell on an updated row is ignored.** An updated category or question always keeps its stored status. Publishing stays a deliberate act in the list, with 245's readiness checks. Where the file's cell differs from the stored status, the preview shows a notice ("draft cell ignored; status stays X").
- **D-02 — New question rows: draft unless the file says `false`, and only if ready.** An empty `draft` cell or `true` makes the new question a draft. `false` publishes it, but only if it passes the same readiness checks as 245's Publish (`apps/frontend/src/lib/admin/questions/readiness.ts`: names, choices, translations). A row that is not ready is an error in the preview, with 245's reasons, and blocks the commit. **This amends D6 and roadmap Phase 247 success criterion 3** ("new questions arrive as drafts") to "new questions arrive as drafts unless the file says `draft: false` and the question is ready". Update ROADMAP.md and REQUIREMENTS.md (D6) in the same change.
- **D-03 — New category rows: same rule as questions.** An explicit new category row with `draft: false` is published only if it passes 245's category readiness checks. The preview states how many questions it makes public, as 245's Publish does. A category **auto-created** from a missing reference is always a draft (IO-05, unchanged).
- **D-04 — `sort_order` cells are honoured when given.** A non-empty `sort_order` is written as given, so reordering in a spreadsheet works and export → unchanged import is a no-op. A new row with an empty cell goes last in its category (questions) or last among categories, through `orderKeys` (`packages/app-shared/src/utils/orderKeys.ts`, the 246 D-06/D-12 rule `lastKeyInCategory + 1`; several new rows keep file order). An updated row with an empty cell keeps its stored key. Readers sort by category position, then question position (246 D-11).
- **D-05 — An explicit clear token.** Import can clear a stored value only through a reserved token, never through an empty cell. Scope: optional top-level fields (for example `color`, `subtype`, `short_name`, `info`) and single locales of a localized field (for example `info.sv`). It never clears a required value (such as `name` in a required locale): that is an error in the preview. It never clears keys inside `custom_data` or `settings`; those stay merge-only. The token must read the same in CSV, XLSX and JSON and survive Excel. The literal and the format handling (an additive v1 change, or version 2 with v1 still read) are at Claude's and the researcher's discretion (see Discretion). The preview shows every clear as a before → (cleared) change.

### Pitfall notices (a general rule)
- **D-06 — The preview shows an info notice for every pitfall it can detect.** This is an operator rule, not a list to stop at. At least:
  - an empty cell over a non-empty stored value ("left unchanged; use the clear token to remove it");
  - an ignored `draft` cell (D-01);
  - a new row arriving as a draft because its cell was empty;
  - a missing category auto-created as a draft, with the closest existing external id (D-11);
  - locale columns the project does not serve;
  - stored items absent from the file, left unchanged (D-16).

  Notices never block the commit. Errors do. The researcher lists further pitfalls from PITFALLS.md and the fixtures, for example `007`-style ids, decimal commas, multiline `info` and BOM/`;` files.

### Answered questions
- **D-07 — A semantic change to an answered question needs one acknowledgement.** The preview runs the editor's `semanticDiff` (`apps/frontend/src/lib/admin/questions/semanticDiff.ts`) against the stored row, with the answer counts from `admin_question_answer_counts`. It lists every affected row with its candidate and party answer counts and the changes in plain words, the same wording as the editor's D1 dialog (246 D-15 included: a filled-in translation is not `choiceLabel`). Commit stays disabled until the admin ticks one confirmation covering all of them. The server re-runs `semanticDiff` at commit and refuses the commit if the set of semantically changed rows differs from the set acknowledged.
- **D-08 — Server check before Commit is enabled.** Once the browser parse is clean, a server action re-validates the normalised data against the stored rows and answers (D7, IO-07). It stamps the project, accepts only external-id references, checks other-project categories, and applies the bounds and ranking rules from MODEL-05 and the type-change rules. It reports per row, localised, the rows the database would refuse, naming no candidate (246's `questionRefusals.ts` mapping). A refusal that still arrives at commit (a race) rolls back everything and is reported in the admin's language.

- **D-19 — Operator ruling (2026-12-15, after research Open Question 1): a read-only fits-check is within D7.** The server check (D-08) may call a new read-only `STABLE SECURITY INVOKER` function, added in the phase's migration, that reports for each submitted question whether every stored answer still fits its new type, choices and settings. It writes nothing. Its per-answer test is the one the answer-guard trigger uses, refactored into a shared `private` helper so the two cannot drift, and pgTAP 81 keeps guarding the trigger. The preview names the rows whose change would refuse stored answers before Commit is enabled. D7's "no rolled-back dry run" still holds.
- **D-20 — Operator ruling (2026-12-15, after research Open Question 2): raise the server body limit, no UI guard.** The adapter-node request body limit (default 512 KB) is raised through `BODY_SIZE_LIMIT` wherever the frontend server runs in production and in production-build testing (the deployment's container environment under `infra/`, and `docker-compose.dev.yml` / the Dockerfile if they set server env). The value covers the largest commit the phase's file cap allows (5 MB file, 5,000 rows) with headroom. No `file.tooManyChanges` message is added.
- **D-21 — Operator ruling (2026-12-16, the open question from 247-12): drop unserved-locale text, with a notice.** When stored text holds a locale the project does not serve (for example after a locale is removed from the settings), export and the import check leave those translations out instead of refusing the project (no more 422 `refusedRows`/`invalid_locale` for that reason alone). The export and import dialogs show a notice naming the locales left out. Text in served locales is unaffected, and an import never clears the stored unserved-locale text. Implemented by plan 247-17, after 247-14 and before 247-15.

### Preview and commit flow
- **D-09 — The import is a dialog on the questions list.** It uses the kit's `AdminDialog` (native `<dialog>`, never bits-ui's) and opens from an Import action on `/admin/questions`. Its steps: choose a file, preview, commit, result. On success the list refreshes. The dialog must handle a long preview, scrolling inside the dialog. Its size and layout are for the UI spec (`/gsd-ui-phase 247`). The View Transition invariant holds: no named document transition while the dialog is open.
- **D-10 — Layout: a summary, then grouped rows.** The summary counts: to create, to update, unchanged, with errors, new draft categories, needing acknowledgement, notices. Then come the sections in this order: Errors; Needs acknowledgement (D-07); Create; Update, with a field-level before → after per locale; Unchanged, collapsed. Notices sit inline on their rows. Commit is disabled while any error remains or the acknowledgement is unticked. Errors carry their 1-based row and column header (the table-form issues already do).
- **D-11 — "Did you mean" is information only.** A question naming a category external id the project lacks shows "creates draft category X; closest existing: Y". To use Y, the admin fixes the file and uploads it again. Nothing is remapped in the preview.
- **D-12 — Staleness: refuse the commit and rebuild the preview.** The preview records every touched row's `updated_at`, and for creates the absence of the external id. If any of them changed by commit time, the commit is refused as a conflict ("changed since the preview") and the dialog offers to rebuild the preview from the same file. This reuses 243's version-conflict check (MODEL-06).
- **D-13 — The commit is one transaction.** Auto-created draft categories, explicit category rows and question rows go through one `bulk_import` call or one wrapper RPC, chosen by the planner, with the merge applied server-side against the rows read inside that transaction. Partial commits never happen.

### Export
- **D-14 — The export is always the whole project.** Every category and question, drafts included with their `draft` cell, whatever the list's filters show.
- **D-15 — A CSV or XLSX export has a column for every locale the project serves.** It carries one column per localized field per project locale, even where the column is empty, so a translator sees what is missing. JSON carries only the values present (canonical form). Exported cells are neutralised against formula injection (IO-03; T-244-15 transferred).
- **D-16 — Rows absent from the file are left untouched.** An import only creates and updates. It never deletes and never unpublishes. Deleting stays in the list (MANAGE-05). The summary states "N stored items not in the file are left unchanged".
- **D-17 — A notice at export when images are left out.** When any exported item has an image, a status banner says how many images were not exported and that stored images are kept on import.

### Dotted-path columns (`col.key.subkey`)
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

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone scope and rulings
- `.planning/workstreams/admin-content/REQUIREMENTS.md`: IO-02..IO-08, operator rulings D1–D7 (D6 amended by D-02/D-03 here), Out of Scope (npm `xlsx`, partial import, editable external ids)
- `.planning/workstreams/admin-content/ROADMAP.md` § Phase 247: goal and success criteria (SC3 amended by D-02)
- `.planning/workstreams/admin-content/STATE.md`: decisions log, v2.20 ownership table (`adminApp.common.json` is v2.20's; this phase adds `adminApp.import.json`), the last full run on record
- `.planning/workstreams/admin-content/research/SUMMARY.md`, `STACK.md`, `PITFALLS.md`, `FEATURES.md`, `ARCHITECTURE.md`: XLSX library pins, CSV/Excel pitfalls, formula injection, import UX

### Prior phase records this phase builds on
- `.planning/workstreams/admin-content/phases/244-question-interchange-format/244-01-SUMMARY.md` … `244-05-SUMMARY.md`: format v1, null/absent semantics, `image` refusal, CSV writer (formula neutralisation left to 247), T-244-15
- `.planning/workstreams/admin-content/phases/244-question-interchange-format/244-RESEARCH.md`
- `.planning/workstreams/admin-content/phases/245-category-and-question-management/245-UI-SPEC.md`: list page, publish readiness, dialogs
- `.planning/workstreams/admin-content/phases/246-question-editor/246-CONTEXT.md`: D-06 `orderKeys`, D-11 per-category order, D-15 semantic diff rule
- `.planning/workstreams/admin-content/phases/246-question-editor/246-UI-SPEC.md`: D1 confirmation wording, refusal messages

### Project rules
- `CLAUDE.md`: E2E hard rule and the targeted-runs-within-a-phase ruling; comment hygiene
- `.agents/code-review-checklist.md`

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `packages/app-shared/src/data/interchange/`: `parseQuestionInterchange` (strict parse, codes only, `locales` option), `flattenQuestionTable` / `unflattenQuestionTable` (table form: the `format_version, kind, external_id, category, type, category_type, draft, sort_order` columns, then `<field>.<locale>`, then `choices, custom_data, settings, color, elections, constituencies, election_rounds, entity_type, allow_open, required, subtype`), `questionInterchangeFromStoredRows` (export, with the `image_omitted` notice), `toBulkImportItems`, `INTERCHANGE_ERROR_CODES`, `issuesFromZod`
- `packages/app-shared/src/utils/csv.ts`: RFC 4180 reader and writer, BOM, CRLF, `,`/`;` detection (formula neutralisation to add)
- `packages/app-shared/src/utils/orderKeys.ts`: keys between neighbours, re-keying (D-04)
- `apps/frontend/src/lib/admin/questions/semanticDiff.ts`, `readiness.ts`, `readinessMessages.ts`, `questionRefusals.ts`, `externalId.ts`: the editor's and the list's rules, reused by the preview (D-02, D-03, D-07, D-08)
- `apps/supabase/supabase/schema/505-question-rpcs.sql`: `admin_question_answer_counts`
- Admin kit `apps/frontend/src/lib/admin/components/`: `dialog` (AdminDialog, ConfirmDialog), `statusBanner`, `errorSummary`, `table`, `emptyState`, `formField`
- `apps/frontend/src/lib/server/admin/requireAdminAction.ts` (`adminFormAction`), `SupabaseAdminWriter`: every action starts with the admin gate and writes on the admin's own session

### Established Patterns
- Server `load` plus named actions on the admin's session, never service role; zod from app-shared; the triggers decide; refusals mapped to localised messages naming no candidate.
- Optimistic concurrency on `updated_at` (243, OV007), used by D-12.
- Messages in namespaced files; this phase's go in `apps/frontend/messages/*/adminApp.import.json` (7 locales).
- `@openvaa/app-shared` builds as separate modules (246 D-14): import/export code must not enter voter chunks.

### Integration Points
- `apps/frontend/src/routes/admin/(protected)/questions/+page.svelte` / `+page.server.ts`: the Import dialog and the Export actions
- `bulk_import` (questions, question_categories; external-id link keys from 244), possibly a new wrapper RPC in a migration after 00037
- dev-seed's interchange loader, which must keep reading v1 if the clear token changes the format

</code_context>

<specifics>
## Specific Ideas

- The operator's own example of a pitfall notice: "updating rows using empty cells which are treated as no edit to a non-empty base". Every such silent no-op must be visible in the preview.
- Export → unchanged import must report zero changes and write nothing (IO-02; it also follows from D-04 and D-14). This holds for each of the three column-expansion settings (D-18).
- The operator raised `col.key.subkey` columns mid-discussion: "only use for common cols in export, e.g. localised text, by default, and add a dropdown setting for subcol expansion (Default, All, None)".

</specifics>

<deferred>
## Deferred Ideas

- Remapping a missing category to the suggested existing one inside the preview (D-11 chose information only).
- Filtered export (only the rows the list's filters show).
- Unpublishing or deleting stored items absent from an import file.
- Clearing keys inside `custom_data` or `settings` through import.
- From REQUIREMENTS.md § Future: a dedicated translator export, a rolled-back server dry run, an audit trail. (Per-choice label columns are no longer deferred; D-18 brings them in.)

</deferred>

---

*Phase: 247-question-import-and-export*
*Context gathered: 2026-12-15*
