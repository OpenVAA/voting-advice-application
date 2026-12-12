# Architecture Research: v2.21 Admin App — Component Harmonisation & Question Editing

**Domain:** Admin content editing (questions, question categories) plus bulk interchange, on an existing SvelteKit + Supabase VAA
**Researched:** 2026-12-12
**Confidence:** HIGH for the integration points (read from the code on this branch); MEDIUM for the recommended designs (they are new and need proving in their phases)

---

## 1. What exists today: the integration surface, measured

### 1.1 Admin write path

| Layer | What is there | File |
|---|---|---|
| Admission | Protected layout admits a session holding an admin grant on this project (`ADMIN_GRANTS`) | `apps/frontend/src/routes/admin/(protected)/+layout.server.ts` |
| Action gate | `requireAdminAction(event)` is called **first** in every admin form action (401/403 split) | `apps/frontend/src/lib/server/admin/requireAdminAction.ts` |
| Writer | `createAdminWriter({ fetch, locals })` gives `SupabaseAdminWriter`, a class over the request's cookie-bearing client: every call runs **as the admin**, never as service role | `apps/frontend/src/lib/api/adminWriter.ts`, `.../adapters/supabase/adminWriter/supabaseAdminWriter.ts` (952 lines) |
| Pattern | `+page.server.ts` `load` reads through the writer; named form `actions` (`saveFields`, `setConfirmed`, …) re-read the row, compare a version (`updated_at`), and call a `SECURITY INVOKER` admin RPC. A version mismatch answers `fail(409, { type: 'changed', current })` | `routes/admin/(protected)/contestants/[entityType]/[entityId]/+page.server.ts` |
| Question writes today | Only `updateQuestion` → `merge_question_custom_data` (SECURITY INVOKER, shallow custom_data merge) for the LLM job features | `504-admin-rpcs.sql` |

**Conclusion:** the question editor follows the contestants page shape exactly: server `load` + named form actions + `SupabaseAdminWriter` methods over the admin's own session. Nothing new in the authority model.

### 1.2 Authority on questions and categories (no change needed)

- RLS (`302-rls.sql` lines 945–1077): `admin_insert|update|delete_question_categories` and `admin_*_questions` all ask `user_can('project', project_id, 'project.edit_questions')`. Held by Root, Account, ProjAdmin **and ProjEditor**; no entity grant holds it.
- Column grants (`303-column-grants.sql`): **none** on `questions`/`question_categories` — `authenticated` keeps full table UPDATE; RLS is the only gate. (Contrast the entity tables.)
- Triggers that are the real validation, for every writer including `bulk_import`: `validate_question_choices` (choice arrays, unique ids, ranking/multiple-choice min/max), `validate_question_type_change` (refuses a type/choices change that would invalidate stored answers), `validate_entity_type_list`, `enforce_external_id_immutability` (external_id unchangeable **once set**; setting it from NULL is allowed), `cascade_question_delete_to_answers`, storage cleanup triggers.
- `questions.category_id` is `NOT NULL REFERENCES question_categories(id)` with **no ON DELETE action** → deleting a category that still has questions fails with 23503. The editor must either refuse or delete/move questions first.
- Storage: `storage_path_can` maps `questions`/`question_categories` to `project.read_structure` / `project.edit_questions` already.

### 1.3 Audit log does not fit questions

`admin_audit_log` (`110-admin-audit-log.sql`) is contestant-shaped: `entity_type public.entity_type NOT NULL`, `entity_id NOT NULL`, a closed `action` CHECK list, and `private.audit_record` refuses a caller without `project.edit_entities`. Its stated purpose is "one row per administrator action on a contestant", protecting personal data. Questions are not entities.

**Recommendation:** do **not** audit question edits in v2.21. Questions carry no personal data, and generalising the log (nullable `entity_type`, a `subject_table`, new actions, a second permission in `audit_record`) is a schema change of the audit model with its own pgTAP census (`64-admin-audit-log.test.sql`). Record it as an explicit out-of-scope decision in REQUIREMENTS; if the operator wants it, it is a separate phase after the editor (confidence MEDIUM — operator call).

### 1.4 Voter/contestant read path for questions

There is exactly **one** read path into the apps: `public.get_questions(p_project_id, …)` (`505-question-rpcs.sql`), `SECURITY INVOKER`, `to_jsonb(row)` of every column, ordered by `sort_order NULLS LAST, id`. Callers:

- `SupabaseDataProvider._getQuestionData` (`apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts:583`) — voter app, Contestant App, and the admin LLM features through `lib/admin/utils/loadElectionData.ts`.
- The server-side **local** adapter mirrors the filter semantics (`lib/server/api/adapters/local/dataProvider/localServerDataProvider.ts:122`).
- `dev-seed` reads the tables directly with the service role (`loadAccounts.ts`, `supabaseAdminClient.ts`).

Answers live in `candidates.answers` / `organizations.answers` jsonb keyed by question id; `get_nominations` and the entity reads return them whole.

### 1.5 bulk_import (`501-bulk-operations.sql`)

- `SECURITY INVOKER`, one transaction, collections processed in `processing_order` with `question_categories` **before** `questions`.
- Each item needs `external_id` and `project_id`; upsert `ON CONFLICT (project_id, external_id)`; **only the keys present are written** (partial update).
- `questions.category` is resolved by `resolve_external_ref` (`{"external_id": "…"}` or a uuid string); a missing external id **raises** `External reference not found …` — it cannot create the category.
- Fails on the **first** bad row with a message that names table/external_id at best; no per-row error list, no dry run.
- `election_ids` / `constituency_ids` on questions and categories are **jsonb arrays of uuids**, not resolved from external ids. dev-seed works round this with an `_elections` sentinel and a second pass, `linkQuestionScopes` (`packages/dev-seed/src/supabaseAdminClient.ts`).
- dev-seed holds a transcription of `_bulk_upsert_record`'s relationship block and `skip_columns`, guarded by a parity test that reads the SQL (`packages/dev-seed/src/template/permittedKeys.ts`, `tests/template/permittedKeys.test.ts`), and `TABLE_COLUMNS` is checked against the generated types in both directions at compile time.

### 1.6 Admin components today

- `apps/frontend/src/lib/admin/components/` — `table/AdminTable` (columns as snippets, sticky, row headers; tested), `jobs/*`, `languageFeatures/LanguageSelector`.
- Feature folders with their own components: `lib/admin/contestants/components/*` (11 components: `ContestantTable`, `EntityFieldsForm`, `NominationsPanel`, `CopyLinkDialog`, …), `lib/admin/pendingTasks/components/*` (`BulkActionBar`, `RowActions`, `CreatePartyDialog`, `ResolveRequestDialog`, …), `lib/admin/gates/AdminSetPasswordGate`.
- Shared kit imported by admin code (counts of import lines): `#lib/components/button` 13, `modal` 12, `buttonWithConfirmation` 6, `errorMessage` 4, `loading` 3, `select` 2, `tabs`, `input`, `headingGroup`, `controller`, `alert` 1 each; plus `#lib/dynamic-components/{accountScreens,gates,navigation,footer}`.
- Raw DaisyUI classes in admin markup: `btn` ~35, `input` ~24, `select` ~18, `checkbox` ~13, `card` 6, `badge` 5 — i.e. admin pages mix the shared `Button`/`Input` components with hand-rolled DaisyUI markup. ~5,200 lines of `.svelte` under `routes/admin` + `lib/admin`.
- Audit findings already visible: `AdminNav.svelte` has an unlocalised `"Jobs Monitoring"` label, and a nav item to `AdminAppFactorAnalysis` whose route directory does not exist under `routes/admin/(protected)/`.
- `#lib/components/input/Input.svelte` already supports multilingual text (`requiredLocale`, `multipleText`), reorder (`Input.reorder` test), select/selectMultiple, number, image — this is the natural base for localized question fields and choice lists.

---

## 2. Recommended architecture

```
┌──────────────────────────── Admin App (routes/admin/(protected)/questions) ────────────────────────────┐
│  +page.svelte (list, reorder, publish)   [questionId]/+page.svelte (editor)   import/ + export (UI)     │
│        │ form actions                          │ form actions                     │ client: parse file  │
│        ▼                                       ▼                                  ▼  → canonical JSON   │
│  +page.server.ts  ── requireAdminAction FIRST ── zod re-validate (app-shared schema) ── SupabaseAdminWriter│
└───────────────────────────────────────────────┬────────────────────────────────────────────────────────┘
                                                │ admin's own session (authenticated role)
┌───────────────────────────────────────────────▼────────────────────────────────────────────────────────┐
│ Postgres                                                                                                │
│  direct table writes under RLS (edit_questions)    admin_reorder_questions()    import_questions()      │
│        │ triggers validate                              │                          │ wraps bulk_import  │
│        ▼                                                ▼                          ▼  + draft categories │
│  questions / question_categories  (+ draft boolean on both)                        + scope link keys    │
│        ▲                                                                                                │
│  get_questions()  ── excludes drafts ──► voter app, Contestant App, local adapter parity                 │
└────────────────────────────────────────────────────────────────────────────────────────────────────────┘
        ▲ one canonical interchange schema (packages/app-shared/src/data/schemas/questionInterchange)
        └── used by: frontend import/export (client + server), dev-seed fixed[] question templates
```

### 2.1 Component responsibilities (new vs modified)

| Component | New / Modified | Responsibility |
|---|---|---|
| `schema/103-questions.sql` | **Modified** | `draft boolean NOT NULL DEFAULT false` on both tables |
| `schema/505-question-rpcs.sql` `get_questions` | **Modified** | Exclude draft categories, draft questions, and questions whose category is draft |
| `schema/302-rls.sql` anon/authenticated SELECT on both tables | **Modified** | Draft rows visible only to `project.edit_questions` holders (defence in depth) |
| `schema/501-bulk-operations.sql` | **Modified** | Link keys `elections` / `constituencies` on `question_categories` and `questions` items, resolved by external id into `election_ids` / `constituency_ids` |
| `schema/505-question-rpcs.sql` `import_questions(p_project_id, p_data, p_dry_run)` | **New** | Scope to the two collections, stamp project, create missing categories as drafts, call `bulk_import`, dry run with per-row errors |
| `schema/505-question-rpcs.sql` `admin_reorder_questions(p_project_id, p_category_ids, p_question_ids)` | **New** | Atomic `sort_order` rewrite (SECURITY INVOKER) |
| migration `000NN_question_drafts_and_import.sql` + `migrations.manifest.json` | **New** | Same change as the schema files |
| pgTAP `78-question-drafts.test.sql`, `79-import-questions.test.sql`; edits to `22-content-policies`, `30-closed-project`, `25-matrix-conformance` if policy text changes | **New / Modified** | |
| `packages/supabase-types` (`yarn db:types`) | **Regenerated** | New column, new RPCs |
| `packages/app-shared/src/data/schemas/questionInterchange.ts` | **New** | zod schema + types of the canonical JSON; pure row ↔ interchange mappers; table (CSV/XLSX) flatten/unflatten |
| `packages/dev-seed` `TABLE_COLUMNS`, `permittedKeys` relationship/link transcription + parity test | **Modified** | Track the new column and the new link keys |
| `lib/server/api/adapters/local/.../localServerDataProvider.ts` | **Modified** | Drop draft rows, for parity with `get_questions` |
| `SupabaseAdminWriter` | **Modified** | `listQuestionContent`, `createQuestion`/`createCategory`, `updateQuestion(id, changes, expectedVersion)`, `deleteQuestion`/`deleteCategory`, `reorder`, `importQuestions(payload, dryRun)` |
| `routes/admin/(protected)/questions/**` | **New** | List + reorder + publish, editor per question / category, import, export |
| `lib/admin/questions/` (columns, labels, form parsing, `components/`) | **New** | Feature folder mirroring `lib/admin/contestants/` |
| `lib/routes/route.ts` (`AdminAppQuestions`, `AdminAppQuestion`, `AdminAppQuestionCategory`), `routeConsistency.test.ts`, `AdminNav.svelte`, `analytics/pageviewRoutes.ts` | **Modified** | |
| `lib/admin/components/` (the kit) | **Modified** | The harmonised Admin kit; see § 5 |
| `tests/tests/specs/admin/admin-questions.spec.ts` + project in `tests/playwright.config.ts` | **New** | E2E on reserved **draft** rows so no voter spec sees them |

---

## 3. The draft state — recommendation

### Candidates considered

| Design | Pros | Cons |
|---|---|---|
| A. `draft boolean` on **categories only** | Smallest change; meets the import requirement | An admin cannot stage a new question inside a live category; every new question created in the editor is live immediately — and a new opinion question changes every voter's matching the moment it is saved |
| **B. `draft boolean` on both tables (recommended)** | One rule for both; editor can create questions as drafts and publish deliberately; import can bring in new questions without exposing them | Two columns, slightly larger pgTAP surface |
| C. `status` enum (`draft`/`published`/`archived`) | Room for archive | Nothing in the milestone needs a third state; enum changes are costlier later than adding a column; YAGNI |
| D. Separate staging tables or a `drafts` jsonb in app_settings | Keeps live tables clean | Duplicates every validation trigger and the bulk_import path; two sources of truth — rejected |

### Recommended: B

- `draft boolean NOT NULL DEFAULT false` on `question_categories` and `questions`. **Default false** keeps every existing writer (dev-seed templates, operator imports, E2E datasets) unchanged: a row that does not say `draft` is published. Only `import_questions`' auto-created categories and the editor's "New question / New category" set `true`.
- **Effective visibility rule:** a question is public iff `NOT q.draft AND NOT category.draft`. Stated once in SQL (a `private.question_is_published(q)`-style predicate or an inline join in `get_questions`).
- **Read-path exclusion, two layers:**
  1. `get_questions` filters drafts **unconditionally** (for admins too), so the voter app and Contestant App never receive one, and an admin previewing the voter app sees what voters see. The existing orphan filter in the adapter (`questions.filter(row => categoryRows.has(row.category_id))`) then also drops questions under a draft category, but the SQL should not rely on it.
  2. RLS SELECT on both tables: `anon` → `project_open_for_voters(project_id) AND NOT draft`; `authenticated` → `user_can(…,'project.edit_questions') OR ((user_can(…,'project.read_structure') OR project_open_for_voters(project_id)) AND NOT draft)`. Without this, a contestant (who holds `read_structure`) could read drafts straight from PostgREST. For a question under a draft category, row-level RLS on `questions` cannot see the category cheaply; accept that a draft *category*'s published questions are filtered by `get_questions` only, or add a definer helper — decide in the schema phase (LOW-cost either way).
- **Admin LLM features** (`question-info`, `argument-condensation`) read through `get_questions` and therefore skip drafts. If generating info for draft questions is wanted, add `p_include_drafts boolean DEFAULT false` that is honoured only when the caller holds `project.edit_questions` — otherwise leave it.
- **Answers to a draft question:** contestants cannot see one, so they will not answer it, but `upsert_answers` does not refuse it. Optional hardening: refuse a non-admin answer to a draft question in `upsert_answers` (`503-entity-rpcs.sql`). Answers already stored to a question that is later re-drafted remain in the entity's `answers` jsonb and are returned by entity reads — an information leak of low value; note it, do not build for it.
- **Impact checklist:** schema file + appended migration (next free five-digit number at the time of writing; v2.20 is appending in parallel on the same base, so expect a renumber at rebase) + `migrations.manifest.json` + `yarn db:types` + `yarn db:lint:sql` + dev-seed `TABLE_COLUMNS` (compile error otherwise) + local adapter parity + pgTAP (drafts hidden from anon, from an entity grantee, shown to a project editor, excluded from `get_questions` for all three; `bulk_import` without `draft` key leaves it false; type-check of `30-closed-project`).
- `packages/data` needs **no** draft concept: drafts never reach a `DataRoot`.

---

## 4. Import / export

### 4.1 One canonical JSON shape

The canonical interchange is **a `bulk_import` payload restricted to two collections, with external ids for every reference and no project or row ids**:

```jsonc
{
  "question_categories": [
    { "external_id": "cat-economy", "name": { "fi": "Talous", "en": "Economy" }, "category_type": "opinion",
      "sort_order": 1, "draft": false, "elections": [{ "external_id": "el-2027" }] }
  ],
  "questions": [
    { "external_id": "q-tax", "category": { "external_id": "cat-economy" }, "type": "singleChoiceOrdinal",
      "name": { "fi": "…", "en": "…" }, "choices": [{ "id": "1", "label": { "fi": "…" }, "normalizableValue": 1 }],
      "custom_data": {}, "sort_order": 1, "draft": false }
  ]
}
```

- Snake_case column names, exactly as `bulk_import` reads them, so the import path needs no renaming layer and the export is `select` + a projection.
- `category` uses the existing relationship key; `elections` / `constituencies` are **new link keys** on both collections (see 4.3) replacing uuid arrays, so a file exported from one project imports into another.
- The zod schema lives in **`packages/app-shared/src/data/schemas/questionInterchange.ts`**: app-shared already depends on `zod` and `@openvaa/data` and is a dependency of both the frontend and `dev-seed`, so both validate one shape. Per-type rules (choices required for choice types, min/max bounds) mirror the triggers as a *preflight*, not a replacement: the triggers remain authoritative.
- **dev-seed relation:** dev-seed's `fixed[]` question rows already reduce to `bulk_import` items (the writer strips `_`-sentinels and sends link keys). Make the interchange schema the type of dev-seed's `question_categories`/`questions` fixed rows (or a `fromInterchange(json)` helper that yields them), and once `bulk_import` resolves `elections`/`constituencies` itself, `linkQuestionScopes`' second pass can be retired for those two collections. Retiring it is optional for this milestone; making a template able to load an exported JSON file is the deliverable that proves "one format serves both".

### 4.2 Table (CSV/XLSX) shape

A flat, lossless projection of the canonical JSON, one sheet/file per collection: `external_id`, `category_external_id`, `type`, one column per locale per localized field (`name.fi`, `name.en`, `info.fi`, …), `choices` as a JSON cell (or `choice.<n>.id` / `choice.<n>.label.<locale>` columns — decide in the import phase; JSON cell is simpler and lossless), `custom_data` as JSON, `elections` as a `;`-separated external-id list, `draft`, `sort_order`. Flatten/unflatten lives beside the schema in app-shared and is unit-tested round-trip (`json → table → json` is identity).

**Pitfall to design for:** `bulk_import` writes every key present; an empty cell becomes `null` and **overwrites** a stored value. The unflattener must omit keys for empty cells (or offer an explicit "clear" token), otherwise a partial spreadsheet wipes translations.

### 4.3 Where parsing and writing happen

| Step | Where | Why |
|---|---|---|
| File parse (CSV/XLSX → rows) | **Client** (lazy-loaded in the import route only) | No upload of an arbitrary file to the server; parsing libraries never enter the server bundle; instant feedback |
| Unflatten + zod validate | Client (preview) **and** server action (authoritative) | The server must not trust the client's JSON |
| Dry run | Server action → `import_questions(…, p_dry_run => true)` | The triggers are the real validation; only the database can say whether a row passes them |
| Commit | Server action → `import_questions(…, false)` via `SupabaseAdminWriter.importQuestions` | Admin session, RLS, one transaction |
| Export | Server `load` or `+server.ts` GET reads rows as the admin (RLS shows drafts), maps uuids → external ids, returns JSON; table encoding done client-side (or server-side CSV) | Symmetric with import; uses the same app-shared mappers |

### 4.4 `import_questions` RPC (new, SECURITY INVOKER, wraps `bulk_import`)

1. Refuse any collection other than `question_categories` and `questions`; refuse items carrying `project_id`/`id` that disagree; stamp `project_id` on every item.
2. Collect the category external ids that `questions[*].category` names and that are neither in the payload's `question_categories` nor in the project; `INSERT … (project_id, external_id, draft, name) VALUES (…, true, {<project default locale>: external_id}) ON CONFLICT DO NOTHING`. Same transaction, same RLS (`edit_questions`), race-free. Return their external ids so the UI can say "3 categories were created as drafts".
3. Call `public.bulk_import(stamped)` — the import goes **through** its validation, as the milestone constraint requires.
4. Dry run: run steps 2–3 inside a `BEGIN … EXCEPTION` block that always ends by raising a private sentinel, catch it, and return the would-be counts; for the error report, process items one by one in per-item sub-blocks and collect `{collection, external_id, sqlstate, message}` instead of stopping at the first.
5. Return `{ question_categories: {created, updated}, questions: {created, updated}, draft_categories: [...], errors: [...] }`.

Extending `bulk_import` itself with the `elections` / `constituencies` link keys (step in § 2.1) is preferred over resolving them in the wrapper, because dev-seed and operator imports benefit too; it follows the existing `constituency_groups` / `constituencies` link-key pattern, and the dev-seed parity test must be updated in the same commit.

**Why not a new `bulk_import(p_data, p_options)` signature:** it changes every caller and the generated types; a wrapper is additive.

### 4.5 External ids for questions created in the editor

`external_id` is nullable and immutable once set. A question created in the UI must get one, or it cannot round-trip. Recommend: the create form requires it, pre-filled with a generated slug (`q-<shortid>`), editable until first save; and an "assign missing external ids" action for legacy rows (setting from NULL is allowed by the trigger). Export rows without an external id are refused or listed as a warning, never exported keyed by uuid.

---

## 5. Component harmonisation and an external library

### 5.1 Where the kit lives

- **`apps/frontend/src/lib/admin/components/`** becomes the Admin kit. Admin feature folders (`lib/admin/contestants/components`, `lib/admin/pendingTasks/components`, the new `lib/admin/questions/components`) compose it; they do not hand-roll DaisyUI markup for buttons, inputs, selects, checkboxes, cards, badges, dialogs or tables.
- **`lib/components/`** stays the cross-app base (voter + contestant + admin). Admin keeps using `Button`, `Modal`, `Input`, `ErrorMessage`, `Loading` from there; the Admin kit wraps or re-exports them where admin needs a variant, rather than forking them. A change to a `lib/components` component for admin needs is a cross-app change and must be guarded by the voter/contestant tests.

### 5.2 Introducing an external library without touching the other apps

- **Import boundary:** the library is imported **only** from `lib/admin/components/**`. Enforce with an ESLint `no-restricted-imports` override (`files: everything except src/lib/admin/components/**`), so a voter or contestant file importing it fails lint.
- **Bundle:** SvelteKit splits per route; a library reachable only from `routes/admin/**` lands in admin chunks. Verify once with the build manifest that no voter entry chunk contains it.
- **Styling:** prefer a **headless** library (Bits UI 2.x is Svelte-5-native; TanStack Table v9's Svelte adapter is runes-based) styled with the existing Tailwind 4 + DaisyUI 5 tokens, so admin and the other apps share one theme. Avoid a styled kit (shadcn-svelte's copied components bring their own CSS variables and a second design language beside DaisyUI). Tailwind 4 scans sources, so classes the library's wrappers use only appear in CSS when used; no `@source` change for `node_modules` is needed with a headless library.
- **Evidence first:** the existing `AdminTable` and `Input` already cover table, multilingual text, select and reorder. The library decision should be made per gap (combobox, menu, sortable list, data grid editing) in the audit phase, not wholesale. Detailed library comparison belongs to STACK.md.

### 5.3 Question editor components (new, in `lib/admin/questions/components/`)

`QuestionList` (on `AdminTable`, grouped by category, keyboard reorder), `CategoryForm`, `QuestionForm` (type switch + `{#key type}` remount, per-type settings panel: choices editor with reorder and per-locale labels, number min/max, multiple-choice/ranking min/max selections), `LocalizedField` (wrapping `Input` multilingual mode over the project's locales), `DraftBadge` / `PublishToggle`, `ImportDialog` (file → preview table → dry-run report → commit), `ExportMenu`. A live **preview** renders the question through the voter `QuestionInput` by building a throwaway `@openvaa/data` object from the form state — preview only.

---

## 6. Patterns to follow

### Pattern 1: Edit raw rows, not `DataRoot` objects
**What:** The editor's model is the database row (typed by `@openvaa/supabase-types` `Tables<'questions'>`), not `@openvaa/data`'s `Question`. **Why:** `DataRoot` fills smart defaults and empty literals for missing values; reading through it and writing back would persist defaults the admin never entered, and it drops drafts. Use `@openvaa/data` only to render a preview.

### Pattern 2: Optimistic concurrency on `updated_at` without a new RPC
**What:** `update(...).eq('id', id).eq('updated_at', expectedVersion).select('updated_at')`; zero rows → answer `fail(409, { type: 'changed', current })`, matching the contestants page. **When:** single question/category saves. Use an RPC only where atomicity across rows is needed (reorder, import).

### Pattern 3: Gate first, validate twice, let triggers decide
`requireAdminAction` → zod parse of the form/JSON (app-shared schema) → writer call → map Postgres errors (trigger messages, 23503 on category delete, 23505 on duplicate external id, OV007-style version refusal) to localised messages.

## 7. Anti-patterns to avoid

| Anti-pattern | Why bad | Instead |
|---|---|---|
| Service-role import from a server route | Bypasses `edit_questions`; breaks the milestone constraint | Admin's own session through `SupabaseAdminWriter` |
| Draft creation in TypeScript before calling `bulk_import` (two round trips) | Not atomic; a failed import leaves orphan draft categories | `import_questions` does both in one transaction |
| Filtering drafts only in the frontend adapter | Contestants and anon can read drafts via PostgREST; local adapter drifts | `get_questions` + RLS + local-adapter parity |
| Exporting `election_ids` as uuids | Not portable across projects; violates "keyed by external id" | `elections` link key with external ids |
| Admin kit forks of `lib/components` components | Two copies drift in a11y fixes | Wrap/compose; change the base with cross-app tests |
| Writing empty spreadsheet cells as `null` | Silently wipes stored translations | Omit keys for empty cells |

## 8. Scalability

Question sets are small (tens to low hundreds of rows per project). `get_questions` is unpaged and aggregated; the draft predicate adds a boolean check and, for the category rule, a join on an indexed FK (`idx_questions_category_id`). Import payloads of a few hundred rows run in one transaction comfortably; per-item sub-blocks in dry run cost one savepoint per row — fine at this scale. Not a concern for this milestone.

---

## 9. Suggested build order (phases from 240)

```
240 Admin component audit + kit decision ───────────────┐ (parallel with 241/242)
241 Schema: drafts + get_questions/RLS + parity ──┐      │
242 Interchange schema (app-shared) + bulk_import  │      │
    link keys + import_questions RPC ◄─────────────┘      │
243 Admin read/write path: writer methods, routes, ◄─ 241 │
    nav, list + reorder + publish                         │
244 Question & category editor UI (all types, ◄── 243 + 240
    all locales) on the kit
245 Import/export UI (CSV/XLSX/JSON) ◄── 242 + 243 + 240
246 dev-seed alignment (template loads interchange JSON; ◄── 242
    optional retirement of linkQuestionScopes for questions)
    — may fold into 242
Last plan of the last phase: full E2E run
```

| # | Phase | Depends on | Delivers | Research flag |
|---|---|---|---|---|
| 240 | Admin component audit & harmonisation decision | — | Inventory, kit in `lib/admin/components`, lint boundary, library decision with evidence, fixes of audit findings (unlocalised nav label, dead factor-analysis link) | Needs comparison research (STACK) |
| 241 | Draft state in the schema | — | Column on both tables, `get_questions` and RLS exclusion, local-adapter parity, migration, `db:types`, dev-seed `TABLE_COLUMNS`, pgTAP | Standard; decide draft-category rule in RLS |
| 242 | Interchange format + import RPC | 241 (`draft` column) | app-shared zod schema + mappers + table flatten (round-trip tests), `bulk_import` `elections`/`constituencies` link keys (+ dev-seed parity), `import_questions` with dry run and per-row errors, pgTAP | Needs deeper research: dry-run sub-transaction pattern, error reporting |
| 243 | Admin data path + list | 241 | Writer methods, routes and route constants, nav, list grouped by category, reorder RPC, publish/unpublish, delete with 23503 handling | Standard (contestants pattern) |
| 244 | Editor | 243, 240 | Per-type forms, localized fields, choices editor, preview, version conflict handling, external-id assignment | Per-type validation details; `validate_question_type_change` UX |
| 245 | Import/export UI | 242, 243, 240 | Client parse (lazy), preview, dry-run report, commit, export JSON/CSV/XLSX | XLSX library choice (STACK) |

**Ordering rationale:** the schema (241) is the dependency root of everything that reads or writes; doing it first also lets E2E for later phases seed **draft** fixture rows that no voter spec can see. The format and RPC (242) are pure backend/shared-package work, testable by pgTAP and unit tests before any UI exists. The kit decision (240) has no backend dependency and must land before the two UI phases, so it runs alongside 241/242. 244 and 245 can run in parallel once 243 is in.

**E2E note:** the base dataset's questions are read by every voter spec. The new `admin-questions` project must write only on rows it reserves **as drafts** (or in a category it creates as a draft and deletes), restore them in its hooks, and finish before the perm chain like `admin-contestants` does (`PERM_CHAIN_ANCHOR`).

---

## Sources (all read on this branch, 2026-12-12)

- `apps/supabase/supabase/schema/103-questions.sql`, `110-admin-audit-log.sql`, `302-rls.sql` (945–1077), `303-column-grants.sql`, `501-bulk-operations.sql`, `504-admin-rpcs.sql`, `505-question-rpcs.sql`, `507-admin-contestant-rpcs.sql` — HIGH
- `.claude/skills/database/schema-reference.md`, `rls-policy-map.md` (permission matrix) — HIGH
- `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts`, `.../dataProvider/supabaseDataProvider.ts`, `routes/admin/(protected)/**`, `lib/admin/**`, `lib/dynamic-components/navigation/admin/AdminNav.svelte`, `lib/routes/route.ts` — HIGH
- `packages/dev-seed/src/template/permittedKeys.ts`, `supabaseAdminClient.ts`, `pipeline.ts` — HIGH
- `apps/supabase/README.md` (schema + appended migration convention) — HIGH
- [Bits UI docs](https://bits-ui.com/docs), [Bits UI migration guide](https://bits-ui.com/docs/migration-guide) — Svelte 5 rewrite, 2.x current — MEDIUM
- [TanStack Table Svelte quick start](https://tanstack.com/table/latest/docs/framework/svelte/quick-start), [v9 Svelte migration](https://tanstack.com/table/latest/docs/framework/svelte/guide/migrating) — v9 adapter Svelte 5 only — MEDIUM
