# Project Research Summary

**Project:** OpenVAA v2.21 — Admin App: Component Harmonisation & Question/Category Editing (workstream `admin-content`, phases from 240)
**Domain:** Admin content editing for a VAA — question/category editor, CSV/XLSX/JSON import/export keyed by external id, draft state, harmonised admin kit
**Researched:** 2026-12-12
**Confidence:** MEDIUM-HIGH (HIGH on repo facts; MEDIUM on new designs; MEDIUM-LOW on external-library fit)

## Executive Summary

The database already carries most of the authority and validation: `project.edit_questions` gates writes through RLS; triggers validate choices, type changes against stored answers, and external-id immutability; `bulk_import` upserts by external id in one transaction. The work is mostly UI and interchange, plus one schema change (draft state). The editor follows the contestants page (server `load` + named actions + `SupabaseAdminWriter` on the admin's own session, never service role). The interchange format is one zod schema in `@openvaa/app-shared`, shaped as a `bulk_import` payload restricted to `question_categories` + `questions`, with every reference an external id. All four researchers order kit/audit before the editor, its largest consumer.

Native HTML + DaisyUI is the default; at most one external library (headless `bits-ui`, for combobox/menu/popover only, on audit evidence). If XLSX is in scope: `read-excel-file` + `write-excel-file`, exact pins; never npm `xlsx` (frozen at 0.18.5, CVE-2023-30533 and CVE-2024-22363).

The main risks are data-safety ones the triggers do not catch: edits that keep stored answers valid but change their meaning; `bulk_import`'s whole-jsonb-column replacement wiping translations and LLM-written `custom_data` from a partial spreadsheet; draft leakage (every entity grant holds `read_structure`); and question delete silently stripping candidates' answers. Mitigations: answer counts and confirmations, merge-before-write import, a draft exemption keyed on `edit_questions`, and validate → preview → commit with all-or-nothing commit. **One operator ruling (D1) blocks the schema phase.**

## Operator Decisions Needed

### D1 — Draft state: the researchers disagree, and the checklist conflicts with every option

`.agents/code-review-checklist.md` (Supabase Backend, first item): "There is NO per-row publication column: public visibility is section 3.4's all-of rule … and 162-16 deleted the last of the ten flags that answered the same question a second way." Any draft column on `questions` or `question_categories` breaks that rule as written, so a ruling is needed whichever option is chosen.

| | FEATURES | ARCHITECTURE | PITFALLS |
|---|---|---|---|
| Where | Both tables | Both tables | Categories only |
| Form | `status` enum | `draft boolean NOT NULL DEFAULT false` | `draft` on categories; a question is effectively draft when its category is |
| Visibility | row and its category published | `NOT q.draft AND NOT category.draft` | derived through the category |
| Exemption | `project.edit_questions` | `project.edit_questions` | `project.edit_questions` |

All three agree: the exemption keys on `project.edit_questions` (every entity grant holds `read_structure`); a question under a hidden category must be hidden too (`DataRoot.getQuestionCategory` throws on a missing category); the default keeps existing writers (dev-seed, operator imports, E2E datasets) publishing.

- **Option A — draft on both tables.** Gain: an admin can stage a new question inside a live category; otherwise a question created in the editor is live on first save, before its choices and translations are done, and a new opinion question shifts every voter's matching immediately. Cost: two columns, a larger pgTAP/RLS surface, a SECURITY DEFINER helper so the questions policy can consult the category.
- **Option B — draft on categories only.** Gain: smallest change meeting the milestone's own trigger (a missing category becomes a draft); one column, one predicate, narrower departure from the checklist. Cost: no staging of a single question in a live category (create-in-a-draft-category-then-move, or live-on-save with a banner); publishing a draft category publishes all its questions, and the UI must say so.
- **Option C — no draft column.** Cannot meet the import requirement.

**Evidence favours A**: the editor's "new question, filled in over several saves" flow is the common case, and the extra cost over B is one boolean and one predicate branch. B is defensible if the operator holds the checklist rule closely and accepts that question-level staging is out of v2.21. If A, a boolean (no third state needed). Amend the checklist line in the same PR: drafts are an editorial state; public visibility otherwise stays derived from section 3.4.

Under either ruling: `get_questions` excludes drafts unconditionally (admin voter-preview matches voters; RLS lets `edit_questions` holders read draft rows directly; `p_include_drafts` only if the LLM job pages need drafts); the answer-write path (`validate_answers_jsonb` / `upsert_answers`) refuses answers to a draft question; stored answers are kept when a question goes back to draft; `packages/data` needs no draft concept.

### D2 — XLSX in scope, or CSV + JSON only?

STACK: CSV + JSON first (zero new dependencies; the existing reader handles `;` and BOM). PITFALLS: XLSX as the primary tabular format (avoids delimiter, encoding and decimal-comma problems). FEATURES: XLSX at launch. If in scope: `read-excel-file@9.3.22` + `write-excel-file@4.1.3`, exact pins, browser entries only, lazy-loaded behind one `tabular` adapter, cells read as strings. **Evidence favours CSV + JSON first, XLSX as a late separable plan** — format, validation and merge are the hard part; XLSX is only serialisation.

### D3 — Are question and category edits audited?

`admin_audit_log` is entity-shaped (`entity_type NOT NULL`, closed action list, `audit_record` requires `project.edit_entities`); auditing questions changes the audit model and its pgTAP census. ARCHITECTURE: no audit in v2.21; FEATURES: P3. **Evidence favours deferring**, with the exclusion recorded in REQUIREMENTS.

### D4 — Adopt bits-ui?

Decided by the audit phase, not now. Default: native HTML + DaisyUI. Adopt `bits-ui@^2.24.0` (with the required peer `@internationalized/date`) only if the audit finds three or more ad-hoc popover/menu/combobox implementations. Never its Dialog/AlertDialog (breaks the `dialog[open]` View Transition invariant and `openDialogs.ts`). Imported only from `lib/admin/components/**`, enforced by an ESLint `no-restricted-imports` override and a voter-chunk check.

### D5 — Choices in a spreadsheet: one JSON cell or columns?

STACK/ARCHITECTURE lean to a JSON cell (lossless, simpler); FEATURES/PITFALLS want explicit `choice.<n>.id` / `choice.<n>.label.<locale>` / `choice.<n>.value` columns so translators get one string per cell. **Evidence favours explicit columns for the translator-facing tabular form, with JSON as the only fully lossless format.** Either way, ids are explicit, never derived from position.

### D6 — Draft default on import

Auto-created missing categories are draft (milestone rule). For new question rows FEATURES proposes "create as drafts", on by default when the project is open for voters; updated rows keep their status unless the file names one. Only matters under D1 Option A; under B, new questions in an existing published category go live on import.

### D7 — Server-side dry run that rolls back

FEATURES/ARCHITECTURE: `import_questions(p_project_id, p_data, p_dry_run)`, a SECURITY INVOKER wrapper that creates draft categories in the same transaction, calls `bulk_import`, and for a dry run raises a private sentinel to roll back, returning counts and per-row errors from per-item sub-blocks. The alternative is client/server validation only. **Evidence favours the rolled-back dry run**: `bulk_import` aborts on the first error and returns only counts, and only the database knows whether a row passes `validate_question_type_change`. Largest new SQL surface; main research flag.

Parse location: STACK/ARCHITECTURE parse in the browser, PITFALLS suggests server-side with caps. Recommended: browser parse; the server accepts only normalised JSON and re-validates with zod, keeping a zip/XML parser off the server.

## Coordination with v2.20 (`origin/feat/voter-production-readiness`, same base)

| Item | Risk | Rule for v2.21 |
|---|---|---|
| Admin front page `routes/admin/(protected)/+page.svelte` | v2.20 refactors it; v2.21 adds a Questions entry | Add one nav item and one card, late; no restructuring before v2.20's front-page phase lands; name a single owner in both STATE.md files |
| `Header.svelte`, `Layout.svelte`, `AdminNav.svelte` | v2.20 rewrites the shared top bar | Don't touch header/layout; AdminNav limited to the new item plus the two audit fixes (unlocalised "Jobs Monitoring", dead factor-analysis link) |
| `adminApp.common.json` (7 locales) | Both add strings | New namespaced files (`adminApp.questions.json`, `adminApp.import.json`, kit strings in their own file) |
| Migration number | Both create the next number after `00026` — certain collision | One migration per phase, written late; re-check both `migrations/` before merge and renumber; regenerate `packages/supabase-types`, never merge it; update `migrations.manifest.json` |
| Branding | v2.20 writes DaisyUI CSS variables per project at runtime | Kit uses DaisyUI semantic colours only (`primary`, `base-*`), never hex or a second token layer; any library headless |
| `app_settings` | v2.20 may add branding keys | No editor settings in that jsonb without coordination |
| Rebase | | `git rebase --onto <new-base> <old-base>`, old base tip recorded in STATE.md |

## Key Findings

### Recommended Stack

Near-zero change: reuse, and add only on evidence.

**Core:**
- **zod 4** (`^4.6.6`, catalog) — import schemas in `app-shared/src/data/schemas/`; `z.toJSONSchema()` can publish the format's schema
- **DaisyUI 5 + Tailwind 4** — the kit's visual layer
- **`AdminTable`** (in-repo, tested) — lists are small, grouped and drag-reordered; TanStack Table v9 adds nothing
- **`csv.ts`** (in-repo, `apps/frontend/scripts/translation-review/`) — RFC 4180, BOM, CRLF, `,`/`;` detection; promote to `packages/app-shared/src/utils/csv.ts` returning error codes, not English strings
- **`sortable.svelte.ts`** (in-repo) — paired with keyboard move buttons (WCAG 2.1.1)

Conditional: the XLSX pair (D2) and `bits-ui` (D4). The 7-day `npmMinimalAgeGate` caps usable versions.

**Avoid:** npm `xlsx`, `exceljs`, `@melt-ui/svelte`, shadcn-svelte, Skeleton, Flowbite-Svelte, a DnD library, server-side `.xlsx` parsing.

### Expected Features

**Must have (table stakes):**
- Admin kit: `Field`, `LocalizedField`, error summary, `AdminDialog`/`ConfirmDialog` with type-to-confirm, persistent `aria-live` status banner (not auto-dismissing toasts), empty state, shared pagination, `AdminTable` sort
- Category list and editor, with delete resolution
- Question list grouped by category, with filters, answer counts and keyboard-operable reorder
- Question editor for every type: per-type panels, choice editor with stable ids and explicit `normalizableValue`, all content locales, "locked by answers" guidance, external id on create (read-only after), version-guarded save, `custom_data` merged never replaced
- Delete with answer-count consequences; unpublish offered instead
- Export: JSON in the `bulk_import` shape with scope ids as external ids; CSV (and XLSX per D2); a template
- Import: upsert by external id, blank cell = unchanged, per-row errors, field diff, all-or-nothing commit, missing category → draft category
- Draft state per D1

**Should have:** translation matrix and translator export, ordinal scale presets, live preview, scope sanity warnings, matching-impact warning on publish.

**Defer:** question audit trail (D3), cross-project reuse, revisioned drafts (anti-feature), in-grid editor, rich text, partial import, editable external id.

### Architecture Approach

`requireAdminAction` first → zod (app-shared) → `SupabaseAdminWriter` → triggers decide. Edit raw rows (`Tables<'questions'>`), never `DataRoot` objects (it fills defaults that would then be persisted). Optimistic concurrency on `updated_at` → `409 changed`. Reorder and import need RPCs for atomicity.

**Major components:**
1. **Schema and RPCs** — draft column(s) and predicate; `get_questions` and RLS exclusion; `elections` / `constituencies` link keys on `bulk_import`; `import_questions`; `admin_reorder_questions`; an answer-count RPC
2. **`questionInterchange.ts` in app-shared** — schema, mappers, table flatten/unflatten, round-trip tests; dev-seed can load an exported file
3. **Admin write path** — writer methods, `routes/admin/(protected)/questions/**`, route constants
4. **Kit** in `lib/admin/components/` (composing `lib/components`, not forking it) and `lib/admin/questions/`
5. **Parity surfaces that break silently** — dev-seed `TABLE_COLUMNS` (compile error), `permittedKeys` with its SQL-reading parity test (same commit as any `bulk_import` change), the local server adapter's draft filter

### Critical Pitfalls

1. **Semantic edits that stay valid** (relabelled choices, changed or position-derived `normalizableValue`, type change, `category_type` change, narrowed scope) — answer counts, a confirmation naming the count, explicit `normalizableValue`. Also a trigger gap: `validate_question_type_change` re-validates bounds for `preferenceOrder` only, not `multipleChoiceCategorical`.
2. **Whole-column overwrite on import** — absent column or empty cell = unchanged (clearing needs an explicit token); merge `name` / `custom_data` before writing (in `import_questions` or the server action); round-trip test per type with `infoSections` present.
3. **Draft leakage and dangling categories** — exempt `edit_questions`, not `read_structure`; hide a question under a draft category; refuse answers to drafts; pgTAP matrix over anon, candidate, party editor, project editor, project admin and a foreign admin; E2E absence assertions in the voter and contestant apps.
4. **Delete side effects** — question delete strips answers and bumps `updated_at` on every affected candidate (an OV007 wave); category delete fails with FK 23503; `bulk_delete` prefix mode is an unescaped `LIKE`. Counts, type-to-confirm, unpublish offered, prefix mode never exposed.
5. **Typo-created draft categories and file trust** — irreversible (immutable `external_id`), and a misspelt category can silently drop a question from the voter app. Preview with "did you mean"; drafts created in the same transaction; `project_id` stamped server-side; `{external_id}` refs only; a `validate_question_category_project` trigger (`resolve_external_ref` accepts a bare UUID and nothing checks the category's project — confirm by pgTAP).

Also: ranking questions freeze once answered (per-type rules and localised trigger-error mapping, which also stops a candidate UUID leaking); CSV/Excel quirks (BOM, `;` with decimal commas, `007` ids, formula injection on export); library bleed into the global `app.css`, DaisyUI class clashes, English strings bypassing Paraglide; no admin axe coverage today (`a11y-smoke` and `contestant-a11y-scan` skip admin pages).

## Implications for Roadmap (suggested phases from 240)

### Phase 240: Admin component audit and library decision
**Rationale:** the editor is the kit's largest consumer; D4 must be decided on evidence first.
**Delivers:** component inventory, kit scope, bits-ui decision with a CSS and bundle budget, the ESLint boundary if adopted, the v2.20 boundary recorded in STATE.md, minimal fixes for the two AdminNav findings.
**Avoids:** pitfalls 11, 12.

### Phase 241: Admin kit build and migration of existing pages
**Rationale:** every later UI phase needs it; no backend dependency, so it can run beside 242.
**Delivers:** `Field`, `LocalizedField`, error summary, dialogs, status banner, empty state, pagination, `AdminTable` sort; existing pages moved off raw `btn`/`select`; axe unit tests per component; an admin axe E2E project; semantic colours only; namespaced message files in 7 locales.
**Avoids:** pitfall 11.

### Phase 242: Content model — drafts, triggers, RPCs (blocked on D1)
**Rationale:** the schema is the dependency root, testable by pgTAP alone.
**Delivers:** draft state per D1 with the `edit_questions` exemption and the category gate; `get_questions` and local-adapter parity; the draft answer-write refusal; the `validate_question_category_project` trigger; the multiple-choice bounds fix; the answer-count RPC; a version guard; `admin_reorder_questions`; a category-delete RPC; migration, manifest, `db:types`, `db:lint:sql`; dev-seed `TABLE_COLUMNS` / `permittedKeys` parity; the pgTAP role matrix; the amended checklist line.
**Avoids:** pitfalls 1 (bounds), 3, 5, 7.

### Phase 243: Interchange format and import RPC
**Rationale:** pure shared-package and SQL work that unblocks the import UI; needs the draft column from 242.
**Delivers:** `questionInterchange.ts` (`format_version`, locale columns from `supportedLocales`, round-trip tests); `bulk_import` link keys with the dev-seed parity update; `import_questions` (whitelist, `project_id` stamping, transactional draft categories, merge semantics, rolled-back dry run with all per-row errors); `csv.ts` promoted to app-shared; a dev-seed template that loads an exported file.
**Avoids:** pitfalls 4, 6, 7, 9, 10.

### Phase 244: List, category editor, reorder, publish, delete
**Rationale:** the smallest vertical slice on the contestants pattern; proves writer methods, routes, nav and E2E isolation first.
**Delivers:** writer methods; routes and `AdminApp*` constants with `routeConsistency.test.ts` and `pageviewRoutes.ts`; the nav item and card, added late; a grouped list with filters and answer counts; category CRUD; keyboard and drag reorder; publish/unpublish with a readiness check; delete dialogs with consequences; an `admin-questions` E2E project writing only to reserved draft rows or its own prefix.

### Phase 245: Question editor
**Rationale:** the largest UI item; depends on 241 and 244.
**Delivers:** type-aware form (`{#key type}` remount), per-type panels, choice editor with explicit ids and `normalizableValue`, localised trigger-error mapping, ranking rules, external id on create, version-conflict handling, `custom_data` merge, unsaved-changes guard, a read-only preview.
**Avoids:** pitfalls 1, 2.

### Phase 246: Import and export UI
**Rationale:** needs 241, 243 and 244; can run beside 245.
**Delivers:** export (JSON, CSV, template, XLSX per D2); import as lazy browser parse → zod preview → server dry-run report → all-or-nothing commit; the preview shows field diffs and new draft categories with "did you mean"; golden fixtures (fi-FI `;` BOM file, multiline `info`, `007` ids, a formula-injection export); XLSX as a separable final plan if in scope.
**Avoids:** pitfalls 6, 8, 10.

### Phase 247: Close
**Rationale:** the repo's E2E rule makes targeted runs per plan and one full run at the end.
**Delivers:** the full E2E run judged against the last full run; voter and contestant draft-absence checks; a contestant-concurrency E2E (admin deletes a question while a candidate page is open); admin axe sign-off in both themes; fi/sv screenshots free of English literals; a voter-chunk and `app.css` budget check; docs and skills; a migration-number and v2.20 boundary re-check after the last rebase.

### Phase Ordering Rationale

- 240/241 (UI) and 242/243 (backend) are independent pairs and can run in parallel; 244 needs 241 and 242; 245 and 246 can run in parallel after 244.
- Schema before UI lets E2E use draft fixture rows no voter spec can see — the seeded question set is shared and E2E projects run in parallel.
- Interchange before the import UI makes the UI a thin consumer of a tested format; the acceptance test is export → unchanged import → no diff.
- One migration per phase, written late, limits the v2.20 renumbering cost.

### Research Flags

Need research during planning:
- **240:** measure the component inventory and the CSS/chunk budget.
- **242:** draft RLS through the category (inline `EXISTS` vs a definer helper); whether `DataRoot` throws on the Supabase path for a dangling category.
- **243:** the rolled-back dry-run pattern, per-row error indexing, SQL merge semantics — the highest technical risk.
- **245:** per-type rules and trigger-refusal mapping.
- **246:** Excel coercion fixtures, plus XLSX behaviour if D2 includes it.

Standard patterns: 241, 244, 247.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH on versions/repo, MEDIUM on library fit | Registry read directly; `tanstack.com` and `cdn.sheetjs.com` unreachable, so those facts come from published packages |
| Features | HIGH repo-grounded, MEDIUM import UX, LOW other VAAs | Other operators' tools are not public |
| Architecture | HIGH on integration, MEDIUM on new designs | `import_questions`, the draft predicate and the reorder RPC are unproven |
| Pitfalls | HIGH DB/code, MEDIUM spreadsheets, MEDIUM-LOW libraries | Several marked "verify" or "confirm by pgTAP" |

**Overall confidence:** MEDIUM-HIGH

### Gaps to Address

- Operator rulings D1–D7, recorded in REQUIREMENTS: D1 blocks 242, D2 scopes 246.
- Dangling category on the Supabase path (FEATURES: `DataRoot` throws; PITFALLS: verify) — test in 242.
- The Contestant App answer writer after a question delete: full map or diff? Verify in 244, cover in 247.
- A cross-project category reference — confirm by pgTAP in 242.
- Performance: `validate_question_type_change` scans every candidate per updated question; `answers ? id` has no GIN index; measure a 200-question import against 2,000 candidates.
- Parse location — confirm the recommended resolution in 243.
- LLM job pages and drafts — default: no `p_include_drafts`.
- Version guard: `version` vs `updated_at` — choose in 242.
- E2E isolation: `admin-questions` mutates only its own rows and finishes before the permission chain, as `admin-contestants` does.

## Sources

### Primary (HIGH)
- `apps/supabase/supabase/schema/` `011`, `103`, `105`, `110`, `302`, `303`, `500`, `501`, `503`, `504`, `505`, `507`; `SupabaseAdminWriter`, `SupabaseDataProvider`, `localServerDataProvider.ts`, admin routes and `lib/admin/**`, `viewTransition.ts`; `packages/data`, `packages/app-shared`, `packages/dev-seed`; `.agents/code-review-checklist.md`, `CLAUDE.md`, `.claude/skills/database/`; npm registry metadata read 2026-12-12

### Secondary (MEDIUM)
- Prior Strapi admin tools (`origin/new-admin-ui-and-new-packages`); v2.20 research (`origin/feat/voter-production-readiness`); import-UX practitioner sources; OWASP CSV Injection; Bits UI and TanStack docs

### Tertiary (LOW)
- Directus import reports; Excel regional-settings behaviour (confirm with fixtures in 246); SheetJS CDN fix distribution

---
*Research completed: 2026-12-12*
*Ready for roadmap: after D1 (blocks 242) and D2 (scopes 246) are recorded*
