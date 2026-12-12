# Feature Research

**Domain:** Admin content editing for a Voting Advice Application (VAA): question and question-category editor, tabular/JSON import-export keyed by external id, draft/publish state, and a harmonised admin component kit (Admin App of OpenVAA, SvelteKit + Supabase)
**Researched:** 2026-12-12
**Confidence:** HIGH for repo-grounded findings (schema, triggers, RPCs, existing admin components read directly); MEDIUM for import-UX conventions (consistent practitioner guidance, vendor blogs); LOW for claims about other VAA operators' internal tools (none are public; inferred from the prior OpenVAA Strapi tooling and general CMS practice).

---

## 0. What the repo already gives us (ground truth)

Read before the tables: most complexity ratings depend on these facts.

| Fact | Where | Consequence for features |
|------|-------|--------------------------|
| `questions` / `question_categories` carry localized jsonb `name`, `short_name`, `info`; `color`, `image`, `sort_order`, `subtype`, `custom_data`, `election_ids`, `election_rounds`, `constituency_ids`, `entity_type`, `external_id`; questions add `type`, `category_id NOT NULL`, `choices`, `settings`, `allow_open`, `required`; categories add `category_type` (`opinion`/`info`/`default`) | `103-questions.sql` | The editor's field set and the export's column set |
| `validate_question_choices`: choice types need >= 2 choices, each `{id}`, unique ids; ranking ids non-blank strings; `minSelections`/`maxSelections` bounds rules | `103-questions.sql` | Editor must pre-validate the same rules client-side and map DB messages to friendly ones |
| `validate_question_type_change`: refuses a type/choices/(ranking) bounds change that would invalidate any stored answer, naming the first entity | `105-answers.sql` | "Locked by answers" UX: the editor must know the answer count and explain before the admin hits the refusal (todo note on ranking questions) |
| `cascade_question_delete_to_jsonb_answers`: deleting a question **silently strips its answers** from every candidate/organization | `105-answers.sql` | Delete is destructive in a way the admin cannot see; needs answer count + strong confirmation |
| `category_id` FK has no `ON DELETE` clause (RESTRICT) | `103-questions.sql` | Deleting a non-empty category fails; UI must move/delete its questions first |
| `external_id` is unique per project **and immutable once set**; nullable | `500-external-id.sql` | Rows created in the editor without one cannot be round-tripped by upsert; editor must assign one (or export must fall back to `id`) |
| `bulk_import` upserts by `(project_id, external_id)`, resolves `category: {external_id}` only; processes `question_categories` before `questions`; **one transaction, first error aborts, returns only `{created, updated}` counts per collection** | `501-bulk-operations.sql` | No per-row error report from the server: per-row errors must come from a client/server-side validation pass (dry run) before the RPC. Only keys present in an item are written, so partial-column imports are natively supported |
| `bulk_import` does **not** resolve external ids inside `election_ids` / `constituency_ids`; dev-seed patches them in a separate post-step (`linkQuestionScopes`) | `501-bulk-operations.sql`, `packages/dev-seed/src/writer.ts` | Export must write election/constituency **external ids** and import must translate them to uuids before calling the RPC, otherwise the file is not portable across projects |
| `resolve_external_ref` raises when a referenced category external id does not exist | `501-bulk-operations.sql` | "Create missing category as draft" must be done by adding a category item to the same payload (categories are processed first), not by relaxing the resolver |
| RLS: read = `project.read_structure` OR `project_open_for_voters`; write = `project.edit_questions`. **Every entity grant (contestants) holds `project.read_structure`** | `302-rls.sql` | A draft hidden only from anon would still be shown to every contestant. Draft filtering must key on `project.edit_questions`, not on read_structure |
| `get_questions` is SECURITY INVOKER, so RLS gates the whole voter and contestant question surface | `505-question-rpcs.sql` | Draft hiding can live entirely in the SELECT policies; no frontend filter needed |
| `DataRoot.getQuestionCategory` → `getChild` **throws** when the category is missing | `packages/data/src/root/dataRoot.ts` | If a draft category is hidden but its published questions are not, the voter and contestant apps crash. A question's effective visibility must include its category's state |
| `customData.hidden` already exists: hidden in the Voter App, visible in the Contestant App | `packages/app-shared/src/data/customData.type.ts` | "Hidden" is not "draft". Keep both; the editor exposes `hidden` as an ordinary option |
| `custom_data` is shared with the question-info and argument-condensation jobs (`infoSections`, `terms`, `arguments`), written via `merge_question_custom_data` (shallow merge) | `504-admin-rpcs.sql` | The editor must merge, never overwrite, `custom_data`; import must not wipe job-generated keys unless the file names them |
| No `version` column on questions/categories (entities have one, `OV007` guard) | schema | Concurrent-edit protection for the editor needs a version or `updated_at` guard to be added |
| `admin_audit_log` action enum covers contestant actions only | `110-admin-audit-log.sql` | Auditing question edits needs new actions (and the table is entity-shaped: `entity_type NOT NULL`) |
| Content locales = `staticSettings.supportedLocales` (en, fi, sv today); UI strings are in 7 locales | `staticSettings.ts`, `EntityFieldsForm` | "Every project locale" = content locales for the localized fields; all admin UI strings in the 7 message locales |
| Existing reusable admin pieces: `AdminTable` (caption, sticky column, row selection), `mergeLocalizedField` + per-locale fieldset in `EntityFieldsForm`, `Modal`-based dialogs (`CreatePartyDialog`, `ResolveRequestDialog`, `BulkActionBar` confirm), `ActionResultReport`, `ButtonWithConfirmation`, URL-held list state in `contestants/listQuery.ts` | `apps/frontend/src/lib/admin/**` | Strong base for the kit; the editor list and the import preview are `AdminTable` consumers |
| Inconsistencies found in the audit: raw `<button class="btn ...">` beside the `Button` component; `select select-bordered` (contestants, pending-tasks) vs `select w-full` (question-info) vs the `Select` component (LanguageSelector); question-info / argument-condensation pages build forms from hidden inputs and have no shared form/field component; no toast/flash system anywhere (outcomes are inline `role="status"` paragraphs or `ActionResultReport`) | route pages | The concrete harmonisation backlog |
| Prior OpenVAA admin tooling (Strapi plugin `openvaa-admin-tools`, branches `new-admin-ui-*`, `WIP-all-ai-features-and-admin-ui`): JSON paste import keyed by `externalId`, upsert semantics, **all-or-nothing** ("If there are any errors during the import, no changes are made"), relations by `{externalId}`; one bespoke CSV importer for nominations with hard-coded columns. No question editor existed; Strapi questions had `draftAndPublish: false` | `git show origin/new-admin-ui-and-new-packages:backend/vaa-strapi/src/plugins/openvaa-admin-tools/...` | Reuse the semantics (upsert by external id, all-or-nothing, relations by external id). Nothing UI-level is worth porting (React/Strapi design system) |

---

## Feature Landscape

### Table Stakes (Users Expect These)

#### A. Question and category list

| Feature | Why Expected | Complexity | Notes / dependencies |
|---------|--------------|------------|----------------------|
| One page listing categories with their questions nested (or a category column), in display order | Admins think "category → statements"; every VAA editor shows the questionnaire as the voter will see it | MEDIUM | Read through `get_questions`-like query **without** the open-for-voters filter and including drafts (admin has `edit_questions`). Render with `AdminTable` (row-header = question name in the admin's content locale, falling back to default locale) |
| Columns: name, type, category, category type (opinion/info), status (draft/published), scope summary (elections/constituencies/entity types), answer count, translation completeness | The admin needs to spot what is incomplete or risky at a glance | MEDIUM | Answer count needs a count of `candidates.answers ? id` + `organizations.answers ? id` per question: a new admin-only RPC (SECURITY INVOKER, gated by `edit_questions`). Translation completeness is computed client-side over `supportedLocales` |
| Filters: election, constituency, entity type, category, category type, question type, status, "missing translation"; plus a text search | Projects with several elections/constituencies have dozens of questions per scope; the contestants list already has search + filters, so admins expect the same | MEDIUM | Reuse the URL-held filter pattern from `contestants/listQuery.ts`. Scope filters must use the same "null/empty = applies to all" semantics as `get_questions` |
| Reordering questions within a category and categories among themselves | Order is part of the questionnaire's meaning; `sort_order` already drives both apps | MEDIUM | Must be keyboard-operable (WCAG 2.1.1): "Move up / Move down / Move to position" buttons as the primary control, drag as an enhancement. The v2.19 ranking input has an accessible reorder pattern to borrow. Write renumbered `sort_order` for the affected siblings in one transaction (one RPC or one `bulk_import` call with only `external_id` + `sort_order`) |
| Empty states: no categories yet, no questions in a category, filter matches nothing | First-run projects are empty; a blank table reads as a bug | LOW | Each with a primary action (create / import / clear filters) |

#### B. Question editor (create / edit)

| Feature | Why Expected | Complexity | Notes / dependencies |
|---------|--------------|------------|----------------------|
| Localized text fields (`name`, `short_name`, `info`) with one input per content locale, saving one locale never loses another | Multilingual VAAs are the norm (fi/sv/en at minimum); partial translation is a normal intermediate state | LOW | Reuse `mergeLocalizedField` and the fieldset pattern of `EntityFieldsForm`. `info` needs a textarea. Show the default locale first and mark it required |
| Type selector covering every `question_type` value (text, number, boolean, image, date, multipleText, singleChoiceOrdinal, singleChoiceCategorical, multipleChoiceCategorical, preferenceOrder) | The data model supports them all; an editor that covers only Likert questions forces the dashboard for info questions | MEDIUM | Type change disabled (with explanation) once answers exist, because `validate_question_type_change` will refuse most of them |
| Per-type settings panel | Each type has its own knobs that today live in `custom_data` | MEDIUM-HIGH (sum of many small panels) | number: `min`, `max` (both set → matchable); text: `longText`, `maxlength`; multipleText: `minItems`, `maxItems`; multipleChoiceCategorical and preferenceOrder: `minSelections`, `maxSelections` with the DB's bounds rules; date: `format` (from `DateQuestionData`); choice types: `vertical`. Shared: `allowOpen` (column `allow_open`, overridden by `custom_data.allowOpen`), `required`, `locked`, `hidden`, `filterable`, `fillingInfo` |
| Choice editor for the four choice types: add, remove, reorder, localized label per locale, stable id, `normalizableValue` for ordinal | Choices are the core of an opinion question | HIGH | Ids must be generated once and never regenerated on reorder/rename (answers reference choice ids). Ordinal: `normalizableValue` defaults to the position, editable. Ranking: ids non-blank strings. Validate >= 2 choices and unique ids before submit, mirroring the trigger |
| "Locked by answers" guidance | The DB refuses edits that invalidate answers; a raw Postgres message is unusable | MEDIUM | Show the answer count; disable or warn on remove/rename choice, type change, bounds narrowing. For ranking with no bounds: explain that adding a choice is refused once answered and offer "set `maxSelections` to the former choice count in the same save" (todo note, v2.19). On refusal, map the trigger message (names entity and rule) to a localized explanation |
| Category assignment (required) and scope: elections, election rounds, constituencies, entity types | Questions differ per election/constituency and between candidates and parties | MEDIUM | Multi-selects fed by `loadElectionData`. Explain that the question's scope narrows within its category's scope (both are filters, null = all). Warn when a question's scope lies outside its category's (it would never show) |
| `custom_data` written by merge, preserving job keys | `infoSections`, `terms`, `arguments` are written by the question-info and argument-condensation jobs | LOW | Use a merge write (extend `merge_question_custom_data` or merge server-side); never replace the whole object from form state |
| External id field: shown, set on create (auto-generated, editable before first save), read-only afterwards | It is the import key and is immutable in the DB | LOW | Auto-generate a readable slug (e.g. `q-<category-slug>-<n>` or a short random id) so every editor-created row round-trips |
| Save with server-side validation, inline per-field errors, and stale-write protection | Two admins editing the same questionnaire is normal before launch | MEDIUM | Needs a `version` column (or `updated_at` compare) on both tables, mirroring the entities' `OV007` guard |
| Preview of the question as voters/contestants see it | Admins check wording and the answer scale visually | MEDIUM | Render the existing question/answer input components from the data model in a read-only frame for the selected locale. Strongly expected but can follow the editor in the same milestone |

#### C. Category editor

| Feature | Why Expected | Complexity | Notes / dependencies |
|---------|--------------|------------|----------------------|
| Create/edit: localized name, short name, info; `category_type` (opinion/info); color (normal/dark); scope (elections, rounds, constituencies, entity types); external id; sort order | Same fields as questions minus the answer bits | LOW-MEDIUM | Same form primitives as the question editor. Color input needs contrast feedback (category colors are shown on voter UI tags) |
| Changing `category_type` warns about effect on matching | Moving a category from opinion to info removes its questions from matching | LOW | Text warning only |
| Delete category: blocked while it has questions, with "move questions to…" or "delete category and its N questions (M answers)" | FK is RESTRICT; admins expect the UI to resolve it rather than show an FK error | MEDIUM | The combined delete must run in one transaction (RPC) and show the cascaded answer loss |

#### D. Deletion when answers exist

| Feature | Why Expected | Complexity | Notes / dependencies |
|---------|--------------|------------|----------------------|
| Delete confirmation that states the consequence: "N candidates and M parties have answered; their answers will be removed permanently" | The cascade trigger strips answers silently; candidates lose work they cannot recover | LOW-MEDIUM | Requires the answer-count RPC. For questions with answers, require typing the question's short name or external id (GitHub-style) rather than one click |
| Offer unpublish (draft) as the non-destructive alternative in the same dialog | Taking a question offline is the usual intent mid-campaign | LOW (once draft exists) | Draft keeps the answers in place |
| Bulk delete from the list selection with the summed consequence | Cleaning up after an import | LOW | `AdminTable` selection + `BulkActionBar` pattern; uses `bulk_delete` by uuid list or external ids |

#### E. Export

| Feature | Why Expected | Complexity | Notes / dependencies |
|---------|--------------|------------|----------------------|
| JSON export of categories and questions in the exact shape `bulk_import` accepts (`{question_categories: [...], questions: [...]}`, `category: {external_id}`, no `id`/`project_id`/timestamps) | Operators already load questions by bulk import (v2.18 deployment shape); export must feed it back losslessly | LOW-MEDIUM | Lossless by construction: jsonb columns stay jsonb. Translate `election_ids`/`constituency_ids` uuids to external ids (see section 0). Rows with no external id: either refuse with a list, or (better) the editor guarantees none exist |
| Tabular export (CSV and XLSX) with flattened localized and choice columns | Translators and campaign staff work in spreadsheets; it is the format they send back | MEDIUM | Column convention below (section F). One sheet per collection in XLSX (`categories`, `questions`); CSV is two files (or a zip) since the collections differ in shape |
| Export respects the current list filters, or exports everything | "Send me the questions of election X for translation" | LOW | Default all; option "only the filtered rows" |
| Deterministic column order and row order (sort_order, then external id) | Diffing two exports in git or a spreadsheet tool | LOW | |

#### F. Import

| Feature | Why Expected | Complexity | Notes / dependencies |
|---------|--------------|------------|----------------------|
| Accept the same three formats the export produces (JSON, CSV, XLSX), detected by extension | Round trip is the point | MEDIUM | XLSX parsing library choice is a STACK question (npm `xlsx` is frozen at 0.18.5 with known CVEs; SheetJS ships fixes only from its own CDN). Parse in the browser or server; validate on the server either way |
| Upsert by external id: matching external id updates, new one creates | Matches `bulk_import`, the prior Strapi tool and every CMS importer | LOW | Native to `bulk_import` |
| Only the columns present are written; blank cell = "leave unchanged" or "clear" decided explicitly | A translator's file with only `name.sv` must not erase `name.fi` | MEDIUM | `bulk_import` writes only keys present, but a jsonb `name` column is written whole, so the importer must **merge localized cells over stored values** (reuse `mergeLocalizedField` semantics) before building the payload. Recommend: blank cell = unchanged; an explicit sentinel (e.g. `#clear`) to clear. Document it in the template header |
| Validation pass ("dry run") before any write, with a preview of what will happen: counts of created / updated / unchanged / errored, per collection | Without it an import is a blind write over live content; universal practice in import UX | HIGH | `bulk_import` cannot do this (first error aborts, counts only). Build a validation step that: parses, checks every row against the schema + trigger rules (choices, bounds, unique ids, enum values, locale keys), resolves category and election/constituency external ids, and computes the diff against current rows. Optionally then call `bulk_import` inside a rolled-back transaction (a `bulk_import_dry_run` wrapper raising at the end) to catch everything the client check missed, including `validate_question_type_change` refusals |
| Per-row, per-column error report with row numbers from the source file, downloadable as the original file plus an `error` column | Admins fix files offline; "row 37: choice id 'agree' duplicated" is actionable | MEDIUM | Errors keyed by (sheet, source row, column). Cross-row errors too: duplicate external ids in the file, two rows naming the same choice id |
| Field-level diff for updated rows (old → new per changed field and locale) | The most likely damage is an unintended overwrite of a translation or choice | MEDIUM-HIGH | Present as an expandable row in the preview table. Unchanged rows collapsed |
| All-or-nothing commit, only after a clean dry run of the same file | The RPC is transactional; partial commits leave a questionnaire half-updated, which voters can see | LOW | Commit button bound to the validated payload (hash), not a re-upload. Refuse commit while any error remains |
| Missing category external id → category created as a draft, listed in the preview as "will be created (draft)" | Milestone requirement; also matches spreadsheet workflows where categories are named ad hoc | MEDIUM | Importer adds a `question_categories` item `{external_id, name: {<default locale>: external_id}, status: 'draft'}` to the payload; `bulk_import` processes categories before questions, so the reference resolves. Its questions are effectively hidden until it is published (see draft section) |
| Result summary after commit (created/updated per collection, link to the list filtered to "changed by this import") | Closure; `ActionResultReport` already exists | LOW | |
| Downloadable template (empty export with headers and one example row per type) | Spreadsheet users start from a template | LOW | Generated from the same column map as the export |

**Column convention for the tabular format (recommended):**

- One column per scalar: `external_id`, `type`, `category` (category external id), `category_type`, `sort_order`, `allow_open`, `required`, `subtype`, `status`.
- Localized fields: `name.fi`, `name.sv`, `name.en`, `short_name.<locale>`, `info.<locale>`: one column per content locale. Dotted headers are the common convention (Directus exports nested data as `author.name`).
- Choices: `choice.1.id`, `choice.1.label.fi`, `choice.1.label.sv`, …, `choice.1.value` (normalizableValue), up to the widest question in the file. Fixed-width repeated groups keep translation in a spreadsheet one cell per string, which is what translators need. Order of groups = choice order.
- Scope lists: `elections`, `constituencies`, `entity_types`, `election_rounds`, each a `;`-separated list of external ids / values (empty = all).
- Known `custom_data` keys get their own columns (`min`, `max`, `min_selections`, `max_selections`, `min_items`, `max_items`, `long_text`, `maxlength`, `hidden`, `locked`, `filterable`, `vertical`). The rest of `custom_data`, plus `settings`, `color`, `image`, travel as one JSON-text column each (`custom_data_json`). Structured job output (`infoSections`, `terms`, `arguments`, `video`, `hero`) is in practice JSON-only; the table is a translation and structure format, JSON is the lossless one.
- Document that **JSON is the only fully lossless format**; tabular round trip is lossless for every first-class field and carries the remainder as JSON text.

#### G. Draft / published state

See the dedicated recommendation in section "Draft state: recommendation" below. Table-stakes items:

| Feature | Why Expected | Complexity | Notes / dependencies |
|---------|--------------|------------|----------------------|
| Draft status on categories and questions, shown in the list and editor | Required for auto-created categories; standard CMS behaviour; protects a live (open-for-voters) project from half-written questions | MEDIUM | Schema change + RLS change + `get_questions` unaffected (INVOKER) |
| Drafts invisible to voters (anon and signed-in without `edit_questions`) **and contestants** | A contestant answering a draft question, or seeing an untranslated one, is a support incident | MEDIUM | RLS SELECT policy: `status = 'published' AND category published` OR `user_can(..., 'project.edit_questions')`. A SECURITY DEFINER helper for the category check (RLS on the joined table, same reason `project_open_for_voters` is definer) |
| Publish / unpublish actions, per row and in bulk | The way to make content live | LOW-MEDIUM | Publish runs a readiness check (default-locale name present, choice labels in default locale, category published or published in the same action) |

#### H. Component harmonisation (the admin kit)

| Feature | Why Expected | Complexity | Notes / dependencies |
|---------|--------------|------------|----------------------|
| Page shell: title, breadcrumb/back link, primary action area, consistent widths and spacing | Every admin page today lays itself out | LOW | `+layout.svelte` under `(protected)` is the place |
| Data table: `AdminTable` extended with sortable headers (`aria-sort`), pagination component (shared by contestants and pending-tasks, which each hand-roll prev/next links), row actions menu, empty-state slot, loading/skeleton state, bulk-selection bar | Tables are the Admin App's main surface | MEDIUM | Builds on existing `AdminTable` + `BulkActionBar`; keep native `<table>` semantics (axe gate) |
| Form primitives: `Field` (label, description, error with `aria-describedby`, required marker), text/textarea/number/select/checkbox/toggle/multiselect, `LocalizedField` (per-locale group), fieldset/section, form-level error summary that receives focus on failed submit | The question editor alone needs ~20 fields; today inputs are hand-styled with three different select classes | MEDIUM | Wrap DaisyUI classes in components so the class drift (`select-bordered` vs `w-full`) cannot recur. `LocalizedField` generalises `EntityFieldsForm`'s snippet |
| Dialog: one `AdminDialog` over `Modal` with title, body, footer actions, focus return, Escape, and a `ConfirmDialog` variant for destructive actions (danger styling, consequence text, optional type-to-confirm) | Four dialogs exist, each assembling `Modal` by hand; `ButtonWithConfirmation` is a third pattern | LOW-MEDIUM | Must obey the "no named View Transition while a modal is open" invariant |
| Feedback: inline status region per form (`role="status"`), a page-level flash after redirecting actions, `ActionResultReport` for bulk outcomes | There is no toast system and outcomes are reported three ways | LOW-MEDIUM | Recommend a **flash/status banner** (persistent until dismissed, `aria-live="polite"`) over auto-dismissing toasts: auto-dismiss fails WCAG 2.2.1 timing unless pausable, and admins need to read counts |
| Empty state component (icon, sentence, primary action) | Used by every list | LOW | |
| Unsaved-changes guard on editor pages | Long forms with seven-locale text; losing work is the top complaint in CMS editors | LOW | `preventNavigation` component already exists in `lib/components` |
| Every string localized in all 7 UI locales; axe-clean in both themes | Project constraint | LOW per component, adds up | Message namespace `adminApp.*` already exists |

### Differentiators (Competitive Advantage)

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Translation-completeness view: matrix of questions × locales, filter "missing in sv", inline edit of the missing cell | The single most time-consuming VAA admin task is chasing translations across 3+ locales | MEDIUM | Same data as the list; cheap once `LocalizedField` exists |
| Translation-only export/import ("export for translator": external id + source locale + target locale columns only) | Translators get a two-column sheet; import merges only that locale | LOW (on top of the tabular importer) | Falls out of the "blank = unchanged, merge localized" rule |
| Choice-scale presets for ordinal questions (Likert 4/5/7 with standard localized labels, agree/disagree) and "copy choices from question…" | VAA opinion questions mostly share one scale; re-typing 5 labels × 3 locales × 30 questions is error-prone | LOW-MEDIUM | Labels from the existing app translations |
| Live voter/contestant preview beside the editor, per locale, light/dark | Catch wording and layout problems (320 px) before publishing | MEDIUM | Reuses existing question components |
| Scope sanity warnings: question outside its category's scope; category with no published questions; opinion category with < N questions in an election | Prevents silent "question never shows" defects | LOW-MEDIUM | Pure client checks over loaded data |
| Matching-impact warning on publish of a new opinion question mid-campaign ("312 candidates have not answered; their match uses imputation") | VAA-specific; protects matching fairness | LOW | Needs answer counts and nomination counts |
| Audit trail of question/category changes (who, when, which fields) | Accountability during a live election; the audit log exists for contestants | MEDIUM | `admin_audit_log` is entity-shaped (`entity_type NOT NULL`, action enum); needs a generalisation or a sibling table |
| Import from a previous project/election (export project A, import into B with id remapping) | Reusing last election's questionnaire | LOW once export translates scope ids to external ids | Mostly documentation plus a "unresolved election ids" mapping step in the preview |
| Diff-based re-import highlighting answer-invalidating changes before commit (via the rolled-back dry run) | The scariest import failure surfaced as a clear row error instead of a transaction abort | MEDIUM | Depends on the dry-run RPC |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Partial import ("import the valid rows, skip the bad ones") | Feels forgiving | Leaves a questionnaire half-updated and visible to voters; contradicts `bulk_import`'s transaction and the prior Strapi tool's rule; re-running a fixed file then mixes states | All-or-nothing commit after a clean dry run; error file lets the admin fix and re-upload quickly |
| Matching rows by name/text when external id is missing | Spreadsheets from staff lack ids | Names change between locales and drafts; mismatches overwrite the wrong question silently | External id required for update; rows without one are "create new" and the preview says so; export always carries ids |
| Editable external id after creation | "I made a typo" | DB trigger forbids it; external systems and prior exports key on it | Delete and recreate before answers exist; or accept the typo |
| Revisioned drafts of published content (a published question with a pending draft copy, Strapi v5 / WordPress style) | Edit wording without voters seeing intermediate text | Two rows per question, answers keyed to one of them, choice-id reconciliation on publish; large schema and RLS cost for a rare need | Single status per row; edits to a published question go live on save (show a "this is live" banner); unpublish first if a rewrite is needed |
| Drag-and-drop as the only reorder control | Looks modern | Fails WCAG 2.1.1 keyboard and many screen readers; DnD libraries under Svelte 5 are a dependency risk | Move up/down/to-position buttons first; drag optional |
| Auto-dismissing toasts for outcomes | Common in admin kits | Timing failure (WCAG 2.2.1) and missed counts; screen readers may not announce them | Persistent status banner with `aria-live="polite"` + `ActionResultReport` |
| Rich-text (HTML/Markdown WYSIWYG) for question text | Bold words, links | Voter app renders plain localized strings; sanitisation and translation of markup; matching UIs truncate | Plain text; `info` and `infoSections` already carry longer content |
| Free-form JSON editor as the main editing UI for `custom_data`/`settings` | Covers every key at once | Unvalidated, unlocalized, error-prone; bypasses per-type rules | Typed controls for known keys; a JSON field only in an "Advanced" disclosure, validated as JSON object, merged not replaced |
| Hard delete as the default action on answered questions | Tidy | Cascade trigger destroys candidates' answers irreversibly | Unpublish by default; delete requires type-to-confirm with counts |
| A spreadsheet-like in-grid editor for all fields | Power users ask for it | Huge effort (cell editors per type, choices, localization, a11y grid pattern) | Tabular export/import is the spreadsheet workflow; the in-app editor is a form |
| Auto-creating missing elections/constituencies on question import | Symmetry with draft categories | Those are structural, drive nominations and matching; a typo would create a phantom election | Unknown election/constituency external id is a row error |

---

## Draft state: recommendation

**Recommendation: a draft state on both categories and questions** (one `status` column, `draft | published`, on each table), with **effective visibility = own status published AND category published**.

Why both, not categories only:

1. **Categories only is not enough to protect a live project.** When a project is open for voters (and the Contestant App is open), a question created in the editor is visible the moment it is first saved, before its choices and translations are done. The editor's natural "New question → fill in over several saves" flow needs a per-question draft. Every CMS the admins know (WordPress, Strapi, Directus, Payload) works per item.
2. **Categories need it anyway** for the milestone's auto-created category, which has only a placeholder name.
3. **The category gate must propagate to its questions.** `DataRoot.getQuestionCategory` throws on a missing category, so hiding a draft category while its questions stay visible crashes both apps. The RLS predicate on `questions` must also check the category's status (SECURITY DEFINER helper `private.question_category_published(uuid)`, because the joined table's own RLS would otherwise filter the check).

How voters and contestants are kept out:

- SELECT policies on both tables become: `(published-effective AND (open_for_voters OR read_structure)) OR user_can(project, 'project.edit_questions')`. Keying the draft exception on `edit_questions`, not `read_structure`, is essential: every contestant holds `read_structure`.
- `get_questions` needs no change (SECURITY INVOKER), and the Admin App reads drafts through its `edit_questions` grant.
- Answers: `validate_answers_jsonb` (or the contestant answer write path) should refuse an answer to a question that is not effectively published, so a stale client cannot write one. Existing answers to a question that goes back to draft are **kept**, not deleted.
- `customData.hidden` stays a separate, orthogonal flag ("contestants answer it, voters do not see it").

What "publishing" means:

- Setting `status = 'published'` on the row (and, for a question in a draft category, publishing the category in the same action, offered explicitly).
- Gated by a readiness check: default-locale `name` present; for choice types every choice has a default-locale label; per-type bounds valid; scope non-contradictory. Missing non-default translations are a warning, not a block.
- Unpublishing is always allowed and non-destructive.
- Edits to a published item go live on save (no revision copy, see anti-features); the editor shows a "Published: changes are visible to voters" banner when the project is open.

Defaults:

- Column default `published`, so `bulk_import`, dev-seed and the E2E datasets keep working unchanged.
- The editor's "New question" / "New category" creates `draft`.
- In the Admin App importer: auto-created missing categories are `draft` (milestone rule); new rows follow a `status` column when the file has one, otherwise the preview offers "create new items as drafts", **on by default when the project is open for voters**. Updated rows keep their current status unless the file names one.

Confidence: HIGH that both are needed (forced by the RLS and `DataRoot` facts above); MEDIUM on the import default (a product call for the operator; flag in requirements).

---

## Feature Dependencies

```
[Admin kit: Field, LocalizedField, Dialog/ConfirmDialog, StatusBanner, EmptyState, Pagination, AdminTable+sort]
    └──required by──> [Question/category list]
    └──required by──> [Question editor] ──> [Per-type panels] ──> [Choice editor]
    └──required by──> [Import preview table]

[Schema: status column + RLS draft predicate + category-published helper]
    └──required by──> [Draft/publish UI]
    └──required by──> [Import: auto-create missing category as draft]

[Schema: version column (or updated_at guard)] ──required by──> [Editor save with stale-write protection]

[Answer-count RPC (edit_questions-gated)]
    └──required by──> [Delete confirmation with consequences]
    └──required by──> ["Locked by answers" guidance in editor]
    └──enhances──> [Matching-impact warning on publish]

[Editor assigns external_id on create] ──required by──> [Lossless export/import round trip]

[Column map (single source: field ↔ CSV/XLSX column ↔ JSON key)]
    └──required by──> [Tabular export] ──> [Template download]
    └──required by──> [Tabular import parser]

[Scope id translation uuid ↔ external id]
    └──required by──> [Export]  └──required by──> [Import]

[Validation/diff pass (+ optional rolled-back bulk_import dry run)]
    └──required by──> [Import preview with per-row errors and diff]
                           └──required by──> [All-or-nothing commit via bulk_import]

[merge semantics for localized jsonb and custom_data]
    └──required by──> [Editor save]  └──required by──> [Import update rows]

[Draft state] ──enhances──> [Delete dialog: offer unpublish instead]
[Partial-row import] ──conflicts──> [All-or-nothing commit]
[Revisioned drafts] ──conflicts──> [single status column + answers keyed by question id]
```

### Dependency Notes

- **The kit precedes the editor:** the question editor is the kit's largest consumer (about 20 field kinds, a localized group, a repeating choice group, two dialogs). Building the editor first on ad-hoc markup would reproduce the drift the audit found and then require a second pass.
- **Draft schema precedes import's auto-create:** the milestone's draft category is meaningless without the RLS predicate; and the predicate must cover questions through their category or the apps crash.
- **Export precedes import:** the importer reads exactly what the exporter writes; the column map is shared code, and round-trip tests (export → import → no diff) are the acceptance criterion.
- **Dry run precedes commit:** `bulk_import` gives no per-row errors; everything the preview shows must come from the validation pass.
- **Partial import conflicts with all-or-nothing:** pick one (recommended: all-or-nothing).

---

## MVP Definition

### Launch With (this milestone)

- [ ] Admin kit: Field/LocalizedField/form error summary, Dialog + ConfirmDialog (type-to-confirm), StatusBanner, EmptyState, Pagination, AdminTable sort + empty state; existing pages migrated off raw `btn`/`select` variants. Essential: every later feature builds on it.
- [ ] Draft status on categories and questions with the RLS predicate (category gate included), publish/unpublish with readiness check. Essential: milestone requirement and live-project safety.
- [ ] Category list + editor (create, edit, reorder, delete-with-resolution).
- [ ] Question list with filters (election, constituency, entity type, category, type, status) and answer counts.
- [ ] Question editor for every type, per-type panels, choice editor, localized fields in every content locale, "locked by answers" guidance, external id assigned on create, version-guarded save, merge of `custom_data`.
- [ ] Delete with answer-count consequence and unpublish alternative.
- [ ] Export: JSON (bulk_import shape) and CSV/XLSX (column convention above), scope ids as external ids.
- [ ] Import: JSON/CSV/XLSX, validation pass with per-row errors and created/updated/unchanged counts, field diff for updates, missing category → draft, all-or-nothing commit through `bulk_import`.

### Add After Validation

- [ ] Translation matrix view and translator export: once admins run a multi-locale project through the editor.
- [ ] Ordinal scale presets / copy choices: when opinion-question authoring volume shows the need.
- [ ] Live preview beside the editor: if wording/layout errors reach voters.
- [ ] Rolled-back `bulk_import` dry run: if the client-side validation misses trigger refusals in practice (it will for `validate_question_type_change`, so consider pulling into MVP if cheap).

### Future Consideration

- [ ] Audit log for question/category changes (needs `admin_audit_log` generalisation).
- [ ] Cross-project questionnaire reuse with an id-mapping step.
- [ ] Revisioned drafts of published items: only if operators demand staged edits during a live election.

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Admin kit (forms, dialogs, table, status) | HIGH | MEDIUM | P1 |
| Draft state + RLS predicate | HIGH | MEDIUM | P1 |
| Question editor (all types, choices, locales) | HIGH | HIGH | P1 |
| Category editor + reorder | HIGH | LOW-MEDIUM | P1 |
| Delete with consequences | HIGH | LOW | P1 |
| JSON export/import | HIGH | MEDIUM | P1 |
| CSV/XLSX export/import with preview + per-row errors | HIGH | HIGH | P1 |
| Field-level diff in preview | MEDIUM | MEDIUM | P1/P2 |
| Rolled-back server dry run | MEDIUM | MEDIUM | P2 |
| Translation matrix / translator export | MEDIUM | LOW-MEDIUM | P2 |
| Live preview | MEDIUM | MEDIUM | P2 |
| Scale presets | MEDIUM | LOW | P2 |
| Audit trail | MEDIUM | MEDIUM | P3 |
| Revisioned drafts | LOW | HIGH | P3 (avoid) |

---

## Competitor / Reference Feature Analysis

| Feature | Prior OpenVAA Strapi admin tools | Generic headless CMS (Directus/Strapi) | Our approach |
|---------|----------------------------------|----------------------------------------|--------------|
| Import keying | `externalId` upsert, relations as `{externalId}` | Directus import does not resolve relations to existing rows (community reports duplicates) | `external_id` upsert via `bulk_import`, relations and scope ids by external id |
| Failure mode | All-or-nothing, no preview | Varies; often per-row partial | All-or-nothing after a validated preview |
| Formats | JSON paste; one bespoke CSV for nominations | CSV/JSON/XLSX with dotted nested headers | JSON + CSV + XLSX from one column map; dotted locale headers |
| Draft/publish | Questions `draftAndPublish: false` | Per-item status, optional revision copies | Per-item status on categories and questions, no revision copies |
| Question editing | Strapi generic content form | Generic forms | Type-aware editor with answer-safety guidance |

---

## Sources

- Repo (HIGH): `apps/supabase/supabase/schema/103-questions.sql`, `105-answers.sql`, `302-rls.sql`, `500-external-id.sql`, `501-bulk-operations.sql`, `504-admin-rpcs.sql`, `505-question-rpcs.sql`, `110-admin-audit-log.sql`; `packages/data/src/root/dataRoot.ts`; `packages/app-shared/src/data/customData.type.ts`; `packages/dev-seed/src/writer.ts`, `generators/QuestionsGenerator.ts`; `apps/frontend/src/lib/admin/**`, `apps/frontend/src/routes/admin/**`; `.planning/todos/pending/2026-10-08-admin-ui-first-update-the-most-crucial-admin-features.md`; `.planning/PROJECT.md` (v2.21).
- Prior branches (HIGH, read via `git show`): `origin/new-admin-ui-and-new-packages` (`backend/vaa-strapi/src/plugins/openvaa-admin-tools/admin/src/components/ImportData.tsx`, `CandidateNominatorFileImport.tsx`, `server/src/services/utils/importableCollections.ts`, `backend/vaa-strapi/src/api/question/content-types/question/schema.json`); `origin/new-admin-ui-dev`, `origin/WIP-all-ai-features-and-admin-ui` (question-info pages only; no question editor).
- Import UX practice (MEDIUM, practitioner sources): [csvbox: row-level errors](https://blog.csvbox.io/row-level-errors-csv/), [csvbox: preview before save](https://blog.csvbox.io/csv-preview-before-save/), [AppMaster: safe bulk imports, preview/validate/commit](https://appmaster.io/blog/safe-bulk-imports-preview-validate-commit), [Dromo: validate CSV imports](https://www.dromo.io/blog/validate-csv-imports-before-they-break-your-app), [mfyz: designing scalable CSV importers](https://mfyz.com/designing-scalable-csv-importers-what-a-good-importer-should-do/), [Smashing: Flatfile import experience](https://smashingmagazine.com/2019/11/flatfile-seamless-spreadsheet-import-experience).
- Directus relational import behaviour (LOW-MEDIUM, issue/forum): [directus#21175](https://github.com/directus/directus/issues/21175), [Directus forum: dotted CSV headers](https://community.directus.io/t/csv-import-header-with-dots-build-hierachical-data-structures/1570).
- XLSX library caveat (MEDIUM): [GitLab advisory CVE-2023-30533](https://advisories.gitlab.com/pkg/npm/xlsx/CVE-2023-30533/), [CVE-2024-22363](https://advisories.gitlab.com/pkg/npm/xlsx/CVE-2024-22363/), [SheetJS issue #2961](https://git.sheetjs.com/sheetjs/sheetjs/issues/2961). Library choice belongs to STACK.md.

---
*Feature research for: v2.21 Admin App — question/category editing, import/export, drafts, admin kit*
*Researched: 2026-12-12*
