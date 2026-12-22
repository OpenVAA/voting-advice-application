# Pitfalls Research

**Domain:** Admin App for a VAA framework: harmonising the Admin App's components (possibly with an external library), plus editing questions and question categories, with tabular (CSV/XLSX) and JSON export and import keyed by external id, where a missing category becomes a draft
**Milestone:** v2.21 (workstream `admin-content`, branch `feat/admin-content-editing`, phases from 240)
**Researched:** 2026-12-12
**Confidence:** HIGH for the database and codebase pitfalls. Each one was read from the cited schema and source files on this branch's base (`146c14b1d`). MEDIUM for spreadsheet and CSV behaviour (OWASP, vendor advisories and long-standing Excel behaviour that agree with each other). MEDIUM to LOW for claims about external component libraries. The STACK research should confirm their versions.

Phase names below are topic labels for the roadmapper to map onto numbers from 240:
**P-Audit** (component audit and library decision), **P-Kit** (harmonised kit and migration of the existing admin pages), **P-Model** (draft state, schema, RPC and RLS changes), **P-Edit** (question and category list, create, edit, reorder and delete UI), **P-IO** (export and import), **P-Close** (full E2E, a11y sign-off, docs).

---

## Critical Pitfalls

### Pitfall 1: Treating "the DB refused nothing" as "the edit is safe for existing answers"

**What goes wrong:**
`validate_question_type_change` (`apps/supabase/supabase/schema/105-answers.sql`) refuses only an edit that makes a stored answer **invalid**. It doesn't refuse an edit that keeps every answer valid but changes what the answers **mean**. All of these pass:
- **Relabelling a choice.** A candidate answered choice `c4` while it read "Agree". After the edit, `c4` reads "Disagree", and the stored answer still matches. Nothing checks labels.
- **Changing an ordinal choice's `normalizableValue`.** `SingleChoiceOrdinalQuestion._normalizeValue` (`packages/data/src/objects/questions/variants/singleChoiceOrdinalQuestion.ts`) positions answers by `normalizableValue`, not by array order. Swapping the values of two choices reverses every candidate's position on the axis. The ids still validate, so the edit is accepted.
- **Reordering ordinal choices.** If the editor derives `normalizableValue` from list position, which is the natural implementation of drag-to-reorder, reordering silently inverts the scale. If it doesn't, the Likert row the voter sees and the axis used for matching disagree.
- **Changing the type** from `singleChoiceOrdinal` to `singleChoiceCategorical` (or back) with the same choice ids. Every answer stays valid, but matching changes from one axis to one-hot subdimensions.
- **Changing `category_type`** from `opinion` to `info`. Every question in the category leaves matching.
- **Narrowing `election_ids`, `constituency_ids` or `entity_type`.** Answers stay stored but no longer apply.
- **Tightening `multipleChoiceCategorical` bounds.** Unlike `preferenceOrder`, the trigger re-validates answers only on a type or choices change, not on a change of `minSelections`/`maxSelections` (the bounds clause in `validate_question_type_change` is ranking-only). A lower `maxSelections` leaves stored answers that the new rule calls invalid.

**Why it happens:**
The trigger is treated as the safety net, so the editor UI is built as a plain form over the row.

**How to avoid:**
- Show an **answer count per question** (candidates plus organizations holding the key) in the list and the editor. Classify each field as **free** (texts, info, colours) or **semantic** (type, choices' ids, `normalizableValue`, choice labels, category type, scope filters, selection bounds).
- Once a question has answers, a semantic edit requires an explicit confirmation that names the count. Consider forbidding a type change outright when answers exist, and offer "duplicate as new question" instead.
- Keep `normalizableValue` an explicit field, never derived from list position. Reorder changes display order only, and the UI says so.
- Fix the multiple-choice bounds gap in the database: extend `validate_question_type_change` to re-validate when a `multipleChoiceCategorical` bound changes, and add a pgTAP test.
- Write a matching-impact unit test: edit `normalizableValue` on a question with answers and assert that the editor showed the confirmation.

**Warning signs:** an editor form with no answer count; `normalizableValue` computed from an index; drag-and-drop on ordinal choices with no explanatory copy; pgTAP has no test for tightening a multiple-choice bound.

**Phase to address:** P-Model (bounds trigger fix, answer-count read). P-Edit (semantic-edit confirmation, explicit `normalizableValue`).

---

### Pitfall 2: Ranking (preferenceOrder) questions freeze once answered, and the UI doesn't know it

**What goes wrong:**
`validate_answer_value` (`011-validation-functions.sql:161`) requires a ranking answer's length to equal **the number of choices** when neither bound is set. Adding a choice to an answered ranking question with no bounds therefore makes every complete ranking too short, so `validate_question_type_change` refuses the edit. Removing a choice that any answer ranks is refused too. Choice ids must be non-blank strings (`validate_question_choices`), and both bounds must stay within 1 and the number of choices. The admin sees a raw Postgres error naming a candidate UUID: `Cannot change question … existing answer for candidate <uuid> would be invalid`.

**Why it happens:**
The editor treats all choice types alike. v2.19 shipped the ranking type with strict invariants, and the editor's author doesn't read them.

**How to avoid:**
- Per-type editor rules taken from the triggers: ranking choice ids are generated non-blank strings, and adding or removing a choice on an answered ranking is either blocked in the UI with an explanation, or offered together with setting `minSelections`/`maxSelections` so existing answers stay valid.
- Map trigger errors to localized, actionable messages. Never surface the SQL text, which also leaks a candidate id to a project editor.
- Add pgTAP and unit tests for "add choice to answered ranking": refused without bounds, accepted with `maxSelections` set.

**Warning signs:** one shared `ChoicesEditor` with no type switch; error toasts containing `existing answer for candidate`.

**Phase to address:** P-Edit (rules, messages). P-Model (confirm there is no trigger gap for ranking).

---

### Pitfall 3: Deleting a question or category has hidden side effects

**What goes wrong:**
- **Question delete strips answers silently.** The `cascade_question_delete_to_answers` trigger removes the key from every candidate's and organization's `answers`. Nothing is recoverable. A mistaken bulk delete during the contestant period destroys candidates' work.
- **The cascade bumps every affected entity's `updated_at`.** `upsert_answers` guards writes with `p_expected_version` (`503-entity-rpcs.sql`). Every candidate editing at that moment who answered the deleted question gets `OV007 the entity has changed since it was read` on their next save. A question deleted during a live contestant period produces a wave of conflict errors.
- **A stale client can resend the deleted key.** If the Contestant App's store still holds an answer for the deleted question and writes it back, `validate_answers_jsonb` treats the key as new and raises `Question … not found in project`, and the whole save fails. *(MEDIUM: depends on whether the contestant writer sends the full map or a diff. Verify.)*
- **Category delete with questions fails with a raw FK error.** `questions.category_id` references `question_categories(id)` with no `ON DELETE` action, so the default `NO ACTION` applies and the delete raises SQLSTATE 23503. A UI that "cascades" by deleting the questions first runs straight into the bullet above.
- **Delete by prefix.** `bulk_delete`'s `prefix` mode is `LIKE prefix || '%'` with no escaping. A prefix containing `_` or `%` matches more rows than intended.

**How to avoid:**
- Delete dialog shows the answer count and the number of entities affected, and requires typing the name or a confirm checkbox when answers exist. During `contestant editing open`, warn more strongly.
- Category delete: refuse while it has questions (show the list), or offer "move questions to …". Never cascade implicitly.
- Prefer delete by `ids` or `external_ids` in the admin UI. Don't expose `prefix`.
- Contestant side: confirm the answer writer drops keys of unknown questions, or that the reload after OV007 heals it. Add an E2E test: admin deletes a question while a candidate's page is open, the candidate saves, and the save succeeds after a refresh with a localized message.
- Consider an `admin_audit_log` action for question and category deletion. The table's `action` CHECK constraint must be extended by migration.

**Warning signs:** `deleteQuestion()` with no count query; a category delete calling `bulk_delete` on questions first.

**Phase to address:** P-Edit (dialogs). P-Model (audit action, optional RPC that returns counts). P-Close (contestant-concurrency E2E).

---

### Pitfall 4: A partial import overwrites whole jsonb columns, wiping locales and LLM-generated data

**What goes wrong:**
`_bulk_upsert_record` (`501-bulk-operations.sql`) builds `ON CONFLICT … DO UPDATE SET col = <given value>` for **each key present** in the item. A jsonb column is replaced whole, never merged. So:
- A CSV with only `name.fi` and `name.en` columns rebuilds `name` as `{fi, en}` and **deletes the sv translation**.
- `custom_data` is replaced whole. It holds number ranges (`min`/`max`), selection bounds, `terms`, and the outputs the admin jobs write through `merge_question_custom_data`: question-info `infoSections`, the argument-condensation results, and video data. An import from a spreadsheet exported before the LLM job ran **erases the job's output**.
- `choices` is replaced whole. A spreadsheet that flattens choices to labels only loses `normalizableValue`, or loses ids so they get regenerated. Regenerated ids are refused when answers exist, or worse, accepted when they don't and the old ids are gone from voters' local storage.
- A **blank cell** is ambiguous: "no change", "clear this locale" or "null the column"? Whatever the parser emits, `null` becomes `col = NULL`.

**Why it happens:**
The RPC was built for seed data loaded whole (dev-seed, the CLI), not for round-tripping human-edited partial tables.

**How to avoid:**
- Decide and document the semantics: **a column absent from the file means unchanged; an empty cell means unchanged; clearing needs an explicit token**, or isn't possible by import.
- Merge before calling the RPC. The import step reads current rows (by `external_id`) and deep-merges localized objects per locale. It merges `custom_data` key-wise, as `merge_question_custom_data` does, and it never sends `custom_data` keys the file doesn't name. Do this server-side, in a SvelteKit server action or a new SECURITY INVOKER RPC, never only in the browser.
- Better: a dedicated `import_questions` RPC (SECURITY INVOKER, `search_path = ''`) that does merge semantics in SQL in one transaction. Keep `bulk_import` unchanged for dev-seed.
- Round-trip test: export, import unchanged, and assert a byte-identical DB state (minus `updated_at`). Run it for every question type and with all 7 locales plus a project that has fewer.

**Warning signs:** the import calls `bulk_import` with objects built straight from parsed CSV rows; no fixture with `customData.infoSections` in import tests.

**Phase to address:** P-IO (semantics, merge), with any RPC in P-Model.

---

### Pitfall 5: Draft leakage, because a "hidden" draft is visible to candidates and breaks the data model

**What goes wrong:**
- `authenticated_select_questions` and `authenticated_select_question_categories` (`302-rls.sql`) admit any caller with `project.read_structure`. Per the permission matrix (`.claude/skills/database/rls-policy-map.md`), **every entity grant holds it**, so candidates and party editors do. A draft predicate added only to the `anon` policy leaks drafts into the Contestant App.
- Gating drafts on `project.edit_questions` instead works for both apps. But `get_questions` is SECURITY INVOKER, so the Admin App, calling the same RPC, sees drafts. That's desired there, but any shared code path that renders questions for an admin who previews the voter app will show drafts.
- **Category hidden, question visible.** `get_questions` filters categories and questions independently. If only categories carry the draft state, and an import attaches a **published** question to a new **draft** category, the voter receives a question whose category is missing. The local adapter drops such a question ("a question is also dropped with its category", `localServerDataProvider.ts`). The Supabase path's behaviour must be checked: the `DataRoot` may throw on a dangling `categoryId`, blanking the voter app. *(Verify; MEDIUM.)*
- **Writes ignore drafts.** `validate_answers_jsonb` looks up the question by id and project only. A contestant client, or a crafted `upsert_answers` call, can answer a draft question. Matching then receives answers for questions voters can't see.
- **Other read paths:** the server-side local adapter reads exported static JSON (`apps/frontend/src/lib/server/api/adapters/local/`). An export pipeline that dumps from the DB as admin includes drafts. `packages/dev-seed` generators and the `e2e/base` template must never emit drafts by default. The admin jobs (question-info, argument condensation) iterate the project's questions and may spend LLM budget on drafts.
- **It conflicts with the checklist rule.** The Supabase section of `.agents/code-review-checklist.md` says there is **no per-row publication column**, because public visibility follows section 3.4's all-of rule. Adding `draft boolean` without addressing that rule fails review.

**Why it happens:**
"Draft" gets implemented as one boolean and one `WHERE`. The two-disjunct RLS shape and the independent category/question filtering aren't obvious.

**How to avoid:**
- Settle in P-Model, with an operator ruling recorded against the checklist rule. Recommended: draft state on **categories only** (the milestone's own trigger), with a question **effectively draft when its category is**. Enforce this in the `questions` SELECT policies through the category (an `EXISTS` on `question_categories`, indexed), or with a SECURITY DEFINER helper in the `project_open_for_voters` style, so one predicate covers anon, contestants and `get_questions`.
- The draft predicate's exemption is `user_can('project', project_id, 'project.edit_questions')`, **not** `read_structure`.
- Add a draft check to `validate_answers_jsonb`, so answering a draft question is refused.
- pgTAP matrix: anon, a candidate in the project, a project editor, a project admin, and another project's admin, each against a draft category and its question. Use the `22-content-policies.test.sql` cell style and extend `25-matrix-conformance` if the matrix changes.
- E2E: a voter project and a contestant project each assert that a seeded draft never renders. Ideally add one seeded draft category to `e2e/base` with a tell-tale name, and assert its absence in the voter and contestant question lists.
- Publishing a draft category publishes its questions: the UI states this.

**Warning signs:** a draft predicate in `anon_select_*` only; no candidate-role pgTAP cell; dev-seed `permittedKeys.ts` unchanged after a column was added.

**Phase to address:** P-Model (column, policies, trigger, pgTAP, dev-seed parity). P-IO (draft creation). P-Close (E2E absence checks).

---

### Pitfall 6: Typos in a category external id silently create draft categories, and immutability makes the typo permanent

**What goes wrong:**
- A question row naming `econmy` instead of `economy` creates a new draft category and moves the question into it. If the draft semantics hide the question (Pitfall 5), the question **vanishes from the voter app** with no error.
- `500-external-id.sql` makes `external_id` **unchangeable once set**. The draft's wrong id can't be corrected. The only fix is to create the right category, move the questions and delete the draft. A question imported under a wrong `external_id` can't be renamed either. Delete and re-create **strips its answers** (Pitfall 3).
- Today `resolve_external_ref` **raises** on an unknown category. Auto-creating drafts needs new code, and if that code runs outside the import's transaction, a failed import leaves orphan drafts behind.
- Questions created in the UI with no `external_id` can't be keyed by an export and re-import (bulk import requires `external_id`). Re-importing such an export either fails or creates duplicates under newly invented ids.

**How to avoid:**
- **Two-step import: validate, preview, then commit.** The preview lists "N questions updated, M created, K **new draft categories**: `econmy` (did you mean `economy`?)", using an edit-distance suggestion against existing ids. New drafts need an explicit tick.
- Create drafts **inside the same transaction** as the questions: a new RPC, or a `bulk_import` extension with a pgTAP test that a later failing row leaves no draft.
- Guard against TOCTOU between preview and commit. Send the preview's snapshot (max `updated_at` or a hash) and refuse the commit if it changed.
- Require or auto-generate `external_id` on UI creation, with a slug suggestion that the admin confirms. The editor shows it read-only after save and explains that it's permanent.
- Normalise ids on import (trim, NFC, reject internal whitespace) **before** lookup, so `"economy "` doesn't create a draft.

**Warning signs:** an import that has no preview step; draft creation in a separate request; `external_id` editable in the edit form.

**Phase to address:** P-IO (preview, normalisation). P-Model (transactional draft creation). P-Edit (external-id field rules).

---

### Pitfall 7: Trusting the client or the file for project, authority and references

**What goes wrong:**
- `bulk_import` reads `project_id` **from each item**. A JSON file exported from project A carries A's `project_id`. Imported into project B's Admin App unmodified, it writes into A if the admin also holds a grant there (RLS allows it), or fails confusingly if not.
- `resolve_external_ref` accepts a **bare UUID string** as a reference and casts it directly. Nothing checks that `questions.category_id` belongs to the question's project. There's no trigger and the FK is on `id` only. A crafted or cross-project file can attach a question to **another project's category**. *(HIGH as read from the schema. Confirm with a pgTAP test.)*
- `election_ids` and `constituency_ids` on questions and categories are **jsonb arrays of UUID strings, not external refs**, with no FK. An export from staging imported into production carries ids that don't exist there. With an election filter applied, `get_questions` then drops the question (`@>` doesn't match), so it **silently disappears** from the voter app.
- Validation done only in the browser (zod in the import dialog) is advisory. The RPC is callable directly through PostgREST with the admin's token.

**How to avoid:**
- The server sets `project_id` from the admin's selected project (`PUBLIC_PROJECT_ID` / the admin context's project) on every item, and refuses any file value that disagrees. Strip `id`, `project_id`, `created_at` and `updated_at` from exports, or include them only as ignored informational columns.
- Accept references **only** as `{external_id}`, and reject UUID strings in the import endpoint. Add a DB trigger `validate_question_category_project` (naming convention `validate_{thing}`) that refuses a `category_id` from another project, with a pgTAP test.
- Export election and constituency scopes as **external ids** and resolve them on import, refusing unknown ones. Never round-trip raw UUIDs.
- Keep server-side zod validation of the parsed rows, then the RPC's own validation and the triggers as the authority. Client-side validation exists only for fast feedback.
- The endpoint accepts only the `question_categories` and `questions` collections, even though RLS would also gate other collections.

**Warning signs:** export JSON containing `"project_id"`; `category: "<uuid>"` in fixtures; `election_ids` exported verbatim.

**Phase to address:** P-Model (trigger). P-IO (endpoint shape, reference mapping).

---

### Pitfall 8: CSV and Excel quirks corrupt data on the way in or out

**What goes wrong:**
- **Encoding.** Excel opens a UTF-8 CSV without a BOM as the system ANSI code page, so `ä`, `ö`, `å` and `õ` become mojibake in fi, sv, et and da. Saved back, the file is Windows-1252.
- **BOM on import.** A leading `U+FEFF` glues onto the first header, so `external_id` isn't recognised and every row fails, or worse, gets keyed by nothing.
- **Delimiter.** Excel in fi, sv, da, et, fr and de locales writes `;`-separated "CSV" with **decimal commas** (`-2,5`). A comma-only parser misreads every row, and `normalizableValue` `"1,5"` parses as NaN or 15.
- **Type coercion.** Excel turns `007` into `7`, `1-2` into a date, long digit ids into `1.23E+15`, and `TRUE` into a boolean. Any of these can change an `external_id`, which then creates a new row or a draft category.
- **Multiline cells** (question `info`) need RFC 4180 quoting. Hand-rolled `split('\n')` parsing breaks them.
- **Formula injection on export.** A question text or candidate-authored text starting with `=`, `+`, `-`, `@`, tab or CR executes as a formula when an admin opens the export (OWASP CSV Injection). Question texts are admin-authored, but `info`, terms and imported content can carry payloads, and exports get shared.

**How to avoid:**
- Export: UTF-8 **with BOM**, CRLF, everything quoted. Offer XLSX as the primary tabular format, because it avoids the delimiter, encoding and decimal problems entirely. Neutralise formula-leading text cells by prefixing `'`, applied only to text cells so negative numbers in numeric columns aren't mangled. Document it.
- Import: strip the BOM; detect the delimiter (`,`, `;`, tab) from the header row; accept a decimal comma only in numeric columns; read every id column **as text** (in XLSX, read cell text or format, not the coerced value); use a real RFC 4180 parser (Papa Parse is the de facto choice) rather than string splitting.
- **XLSX library choice.** The npm `xlsx` package (SheetJS) is frozen at 0.18.5, which is affected by CVE-2023-30533 (prototype pollution) and CVE-2024-22363 (ReDoS). The fixes ship only from `cdn.sheetjs.com` (0.19.3 and 0.20.2+). Either pin the CDN tarball, or choose a maintained alternative, which the STACK research should settle. Parse uploads **server-side** with size, sheet-count and row-count caps. XLSX is a zip, so guard against zip bombs with an uncompressed-size limit.
- Golden fixtures: a Finnish-locale Excel `;` file with a BOM, a file with multiline `info`, a file with `007`-style ids, and a formula-injection export test.

**Warning signs:** `text.split(',')`; no BOM handling; `npm i xlsx` from the registry; ids parsed with `Number()`.

**Phase to address:** P-IO.

---

### Pitfall 9: Flattening localized jsonb and choices into columns without a reversible schema

**What goes wrong:**
- Column naming built from a hard-coded locale list (`name_en`, `name_fi`) breaks for a deployment whose locales differ, and violates the checklist rule against hard-coding `'en'`. Locales come from `staticSettings.supportedLocales`.
- Choices flattened as `choice1_label_fi`, `choice1_value`… leave ids implicit. Reordering spreadsheet columns, or removing a middle choice, shifts every id, so answers point to the wrong choice (Pitfall 1). A ranking question's ids must stay non-blank strings.
- Type-specific `custom_data` (number `min`/`max`, `minSelections`/`maxSelections`, `allowOpen`) is either dropped or exported as an opaque JSON cell that admins edit by hand into invalid JSON.
- `entity_type` filters, `election_rounds` and the `color`/`image` objects get no defined tabular form, so they're dropped on round-trip.

**How to avoid:**
- One versioned **column schema** module in `@openvaa/app-shared` (shared by export, import and tests), generated from `supportedLocales`. Include a `format_version` column or sheet so an old file is detected.
- Choices use explicit id columns (`choice.<n>.id`, `choice.<n>.label.<locale>`, `choice.<n>.value`). Alternatively put choices on a second sheet or in a long format with one row per choice, which is cleaner for XLSX. Never derive ids from position.
- Typed columns for known `custom_data` keys. An `extra_json` cell holds the rest and is validated as JSON on import, with a clear row and column error.
- JSON export/import uses the **same domain shape** as the tabular one, not the raw DB row, so both go through one validator.
- Unknown columns: error, or warn and ignore. Never pass them through, because `_bulk_upsert_record` would fail with SQLSTATE 42703 and abort the whole batch with an unhelpful message.

**Warning signs:** locale strings in column constants; choice ids missing from the export; no `format_version`.

**Phase to address:** P-IO (schema module first, before UI).

---

### Pitfall 10: Partial failure and error reporting in an all-or-nothing RPC

**What goes wrong:**
PostgREST runs each RPC in one transaction, so `bulk_import` writes all or nothing. That's the right behaviour, but:
- The first failing row raises and hides every other error. An admin fixing a 300-row sheet one error per round trip gives up.
- Errors name the DB-level problem (`Each choice must have an "id" property`, `External reference not found …`), not the spreadsheet row and column.
- Splitting into chunks "to make it faster" or "to report per-row results" makes it non-atomic: half the questions land, the categories don't.
- Large files hit the PostgREST and Kong body limit, or the RPC's statement timeout. `validate_question_type_change` loops over every candidate's answers **per updated question**, so re-importing 100 questions in a project with thousands of candidates scans the candidate table 200 times (candidates plus organizations, per question). *(MEDIUM: the cost depends on the `answers ?` key existence check, which has no GIN index.)*

**How to avoid:**
- Validate **everything first** (server-side zod plus app-level replicas of the trigger rules) and return **all** row and column errors with a localized message. Then send one atomic RPC call. Map any residual DB error back to the row through the item index the RPC reports. Extend the RPC's messages to carry the index, as `create_invitations` does with `p_invitations[<i>]`.
- Never chunk a logical import across transactions.
- Measure an import of 200 questions against a seeded project with 2,000 candidates (dev-seed can generate it). Skip the type-change trigger's work when type, choices and bounds are unchanged; it already short-circuits, so make sure the merge step doesn't rewrite `choices` with an equal-but-reordered JSON, because jsonb key order normalises but array order doesn't.

**Warning signs:** the import UI shows one error at a time; a `for (const chunk of chunks)` loop calling the RPC.

**Phase to address:** P-IO.

---

### Pitfall 11: Component-library adoption that leaks into the voter app or breaks the gates

**What goes wrong:**
- **Bundle and CSS bleed.** There is one SvelteKit app and **one global `app.css`**. JS is code-split per route, so a library imported only under `routes/admin` stays out of voter chunks. Its Tailwind classes don't stay out: adding `@source` for the library's `node_modules` (which Tailwind v4 needs, since it doesn't scan `node_modules` by default) grows the CSS **every voter downloads**. A kit component placed in `lib/components` (shared) instead of `lib/admin/components` pulls the library into voter chunks.
- **DaisyUI clashes.** DaisyUI 5 owns global class names: `btn`, `modal`, `table`, `tabs`, `dropdown`, `menu`, `input`, `select`, `badge`, `card`. A library or shadcn-style generated component using the same names, or its own CSS variables (`--radius`, `--primary`), restyles existing voter components or gets restyled by DaisyUI themes. That includes the runtime branding v2.20 introduces (see below).
- **Svelte 5.** Libraries built for Svelte 4 (`export let`, slots, `createEventDispatcher`) compile with warnings under runes mode, which is forced on for non-`node_modules` files in `kit.config.js`. A library's emitted warnings, or type errors in its `.d.ts` against Svelte 5 types, break the **svelte-check 0-errors, 0-warnings gate** (`--fail-on-warnings`). The headless Svelte 5-native libraries (Bits UI 1.x+, Melt UI's next line) avoid this, but verify the version in STACK.
- **Dialogs vs the View Transition invariant.** `viewTransition.ts` strips transition names only when `document.querySelector('dialog[open]')` matches. A library dialog built as a portalled `div[role=dialog]` doesn't match, so the page paints over the dialog during a transition, which breaks CLAUDE.md's first Results Navigation Invariant. A **routed** edit dialog (`/admin/questions/[id]` opened as an overlay) also breaks `isOverlayNavigation`'s stated assumption that the results drawer is the only routed overlay.
- **a11y regressions.** Library focus traps, portals and `aria-*` defaults differ from the native `<dialog>` the app uses elsewhere. Built-in English strings ("Close", "Next page", "Select all", sort labels) bypass Paraglide, which breaks localisation in all 7 locales (`da en et fi fr lb sv`). Data tables with sorting need `aria-sort`. Drag-to-reorder needs a keyboard path.
- **The Context Destructuring Rule.** Wrapping kit components around `getAdminContext()` and destructuring reactive accessors (`const { dataRoot, locale } = ctx`) reproduces the v2.6 and v2.13 bugs. CLAUDE.md records that the codemod found an AdminNav destructure bug and an adminContext spread-of-context bug in this very app.

**How to avoid:**
- P-Audit decides on evidence: inventory every admin component and pattern (table, dialog, form field, multilingual input, toast, tabs). Bring in a library only for primitives DaisyUI can't do accessibly (combobox, a data table with keyboard navigation, sortable lists). Prefer **headless and Svelte 5-native**, styled with DaisyUI classes, so there's no second design system and no second theme variable set.
- Kit lives in `apps/frontend/src/lib/admin/components/` (or a sub-barrel). Add a unit test or lint rule that no file outside `routes/admin` and `lib/admin` imports the library. Check the voter build's chunk graph (`vite build` manifest) for the library name.
- Measure `app.css` size before and after. Use `@source` on the exact library files used, not the whole package. Use `@source inline(...)` safelists, as `app.css` already does.
- Dialogs: use the native `<dialog>` via `showModal()` (the existing pattern), or make the VT strip check generic (`[aria-modal="true"]`, `:modal`) with a test. Don't route edit dialogs. Use a page or a non-routed dialog.
- Every kit component: an axe unit test (the repo's component pattern) plus an admin E2E axe scan. **The `a11y-smoke` and `contestant-a11y-scan` projects don't cover admin pages.** Add an admin axe project.
- Library strings come from props that receive `t()` messages. Grep the bundle for English literals.
- Kit components read `ctx.X`, never destructure. Add the `components` skill's checklist to each P-Kit plan.

**Warning signs:** `@source "../node_modules/<lib>"`; a `.dark` / `--radius` variable appearing in `app.css`; library imports in `lib/components`; `div[role=dialog]` in the DOM; English text in a fi screenshot.

**Phase to address:** P-Audit (decision with a bundle and CSS budget). P-Kit (gates, axe project). P-Close (sign-off).

---

### Pitfall 12: Colliding with v2.20 (voter-production) on shared files, migrations and the Admin front page

**What goes wrong:**
v2.20 (`origin/feat/voter-production-readiness`, same base) plans to rework "the Voter, Contestant and Admin Apps' front pages and the shared top bar", and to move branding into the database. Collision points:
- **Admin front page** `apps/frontend/src/routes/admin/(protected)/+page.svelte`. v2.20 refactors it, and v2.21 adds a Questions entry and harmonises its cards and components.
- **Shared layout and header.** The Admin App renders `lib/layouts/main/Layout.svelte` and `Header.svelte`, and `AdminNav.svelte` (`lib/dynamic-components/navigation/admin/`). v2.20 rewrites the header. A v2.21 kit that restyles the admin nav or header conflicts textually and semantically.
- **Migrations** are numbered sequentially (`00026_preference_order_questions.sql` is the last). Both branches will create `00027_*`. Whichever merges second must renumber, and a renumbered migration already applied to someone's local DB is skipped or applied out of order.
- **Generated types** `packages/supabase-types` always conflict. Regenerate them, never merge them.
- **Theme tokens.** v2.20's runtime branding writes DaisyUI CSS variables per project, and v2.20's research recommends one shared colour-key-to-variable map in `@openvaa/app-shared`. A v2.21 kit that introduces its own token layer, or hard-codes colours, either ignores project branding or fights it.
- **Messages.** Both add strings to `apps/frontend/messages/<locale>/adminApp.common.json` across 7 locales.
- **`app_settings`.** v2.20 may add branding keys to `app_settings`/customization. v2.21 must not add question-editor settings to the same jsonb without coordination.

**How to avoid:**
- v2.21 doesn't touch `Header.svelte`, `Layout.svelte` or the admin front page's structure before v2.20's front-page phase lands. Limit the Questions entry to one nav item and one card added late, or coordinate a single owner. Record the decision in both STATE.md files.
- Use new namespaced message files (`adminApp.questions.json`, `adminApp.import.json`) rather than growing `adminApp.common.json`.
- Use one migration per phase, written late in the phase. Before merging, re-check the highest number on the other branch and on the base (`git show origin/feat/voter-production-readiness:apps/supabase/supabase/migrations/`).
- Kit components use DaisyUI semantic colours (`primary`, `base-*`) only, never literal colours, so v2.20's branding applies to them for free.
- Rebase with `git rebase --onto <new-base> <old-base>` and record the old base tip in STATE.md. This is the same procedure as v2.20's Pitfall 11.

**Warning signs:** conflicts in `Header.svelte` or `adminApp.common.json`; two `00027_` files; hex colours in kit components.

**Phase to address:** cross-cutting. P-Audit records the boundary, P-Kit respects it, and P-Close re-checks it after the last rebase.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Calling `bulk_import` directly with parsed rows | No new RPC | Whole-column overwrites wipe locales and `custom_data` (Pitfall 4) | Never, for human-edited files |
| `draft boolean` checked only in `anon` policy | One-line migration | Candidates see drafts; review fails on the "no publication column" rule | Never |
| Client-only zod validation | Fast UI | Crafted calls bypass it; inconsistent errors | Only as a UX layer over server validation |
| Deriving `normalizableValue` / choice ids from position | Simpler editor | Silent matching inversion; answer mismatch | Never once answers exist |
| Using the library's own theme tokens | Looks good quickly | Ignores v2.20 runtime branding; two theme systems | Never |
| Exporting raw DB rows as JSON | Trivial export | UUIDs and `project_id` leak; not portable across projects | Only as a labelled "backup", never as the import format |
| Hiding admin-only E2E from the full suite | Faster runs | Violates the E2E hard rule; regressions unseen | Never |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| `bulk_import` / `resolve_external_ref` | Passing `{category: "<uuid>"}` or file-provided `project_id` | `{external_id}` refs only; server injects `project_id` |
| `get_questions` (SECURITY INVOKER) | Assuming it hides drafts for everyone | Its result depends on the caller's RLS; admins get drafts |
| `validate_question_type_change` | Assuming it covers multiple-choice bounds | It re-validates bounds only for `preferenceOrder`; fix in P-Model |
| `upsert_answers` versioning | Ignoring OV007 after a question delete | Cascade bumps `updated_at`; contestant must reload gracefully |
| Admin jobs (`merge_question_custom_data`) | Import overwrites `custom_data` | Key-wise merge; never send unknown keys |
| dev-seed `permittedKeys.ts` parity tests | Changing `bulk_import` skip columns or relationships without updating them | The parity test reads the SQL; change both in one commit |
| Paraglide | Library default English strings | Every visible string via `t()` in all 7 locales |
| `viewTransition.ts` | Non-native or routed dialogs | Native `<dialog showModal>`; no routed overlays |
| v2.20 branding | Hard-coded colours in kit | DaisyUI semantic tokens only |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Type-change trigger loops over all entities per updated question | Import of 100+ questions times out | Don't rewrite unchanged `choices`/`type`; measure at 2,000 candidates | Thousands of candidates (the v2.18 deployment scale) |
| Answer counts by scanning `answers ? id` per question | Slow question list | One aggregate query (`jsonb_object_keys` grouped) or RPC; consider caching | Many questions × thousands of entities |
| Category-draft `EXISTS` in questions RLS without index | Voter question load slows | `category_id` is indexed (`idx_questions_category_id`); keep the predicate sargable; `(SELECT …)` wrapping | Large question sets, high voter traffic |
| Client-side XLSX parsing of large files | Frozen tab | Server parse with caps | Files over a few MB |
| Library CSS in global `app.css` | Voter LCP regresses | `@source` only the files used; size budget | Immediately, for every voter |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Exported CSV not neutralising `= + - @` | Formula execution on admin machines (CSV injection) | `'`-prefix text cells; XLSX typed as string |
| npm `xlsx` 0.18.5 | Prototype pollution and ReDoS on uploaded files | CDN build ≥0.20.2, or another library; server-side caps |
| Cross-project `category_id` | Question bound to another tenant's category | `validate_question_category_project` trigger + pgTAP |
| Raw SQL errors in the UI | Leaks candidate UUIDs and schema details to editors | Map errors to localized messages; log details server-side |
| Import endpoint accepting any collection | Writes beyond the questions scope under a broad grant | Whitelist `question_categories` and `questions` |
| Draft gate on `read_structure` | Drafts readable by every entity grantee | Gate on `project.edit_questions` |
| Unbounded upload size or zip ratio | DoS of the frontend server | Byte, row and uncompressed-size limits |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Import with no preview | Typos create invisible drafts; surprises | Validate, then a diff preview, then commit |
| One error at a time | Admin gives up on large sheets | All errors, by row and column, localized |
| Editing semantic fields silently | Candidates' answers change meaning | Answer count plus a confirmation for semantic edits |
| Locale tabs missing project locales | Untranslated questions shipped | Multilingual input over `supportedLocales`; completeness indicator per locale |
| Mouse-only drag reordering | Keyboard and screen-reader admins blocked (WCAG 2.1.1) | Move up/down buttons or the v2.19 ranking input's keyboard pattern, with live announcements |
| `external_id` editable after save | Error from the immutability trigger | Read-only with an explanation |

## "Looks Done But Isn't" Checklist

- [ ] **Draft hiding:** verified for anon **and** a candidate **and** a party editor (pgTAP plus E2E), not just anon.
- [ ] **Question in a draft category:** absent from the voter and contestant apps, and the voter app doesn't crash.
- [ ] **Round-trip:** export, then import unchanged, gives an identical DB for every question type, including ranking, multiple choice with bounds, number with min/max, and `infoSections` present.
- [ ] **Partial-locale import:** a file with only the fi column keeps sv and en.
- [ ] **Excel (fi-FI):** a `;`-delimited, BOM, decimal-comma file imports correctly.
- [ ] **Formula injection:** a `=HYPERLINK(...)` text exports neutralised.
- [ ] **Answered ranking:** adding a choice gives a localized explanation, not a SQL error.
- [ ] **Multiple-choice bound tightening** with answers is refused, or warned about.
- [ ] **Delete during the contestant period:** the open candidate session recovers.
- [ ] **Cross-project:** a file with another project's `project_id` or UUID refs is refused.
- [ ] **Library:** voter build chunks contain no library code; the `app.css` delta is within budget; svelte-check is 0/0; the admin axe project is green.
- [ ] **Localisation:** no English literal in admin screenshots in fi and sv; no hard-coded `'en'`.
- [ ] **dev-seed parity tests** still pass after any `bulk_import` change; `e2e/base` has no unintended drafts.
- [ ] **E2E isolation:** question-editing specs mutate only their own questions (own `external_id` prefix, or own project). The voter and contestant projects share the seeded question set, and E2E runs projects in parallel (3 to 6 workers).

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Import wiped a locale or `custom_data` | MEDIUM | Restore from Supabase PITR or backup; re-run admin jobs; add merge semantics |
| Wrong `external_id` on an answered question | HIGH | Can't be renamed. Needs a service-role migration that bypasses the trigger, or delete and re-create, which loses answers. Prevent with preview and confirmation |
| Drafts leaked to candidates | LOW–MEDIUM | Patch policies by migration; audit who read them (no read audit exists) |
| Ordinal scale inverted after answers | MEDIUM | Restore the previous `normalizableValue`s. Answers themselves are intact, since only interpretation changed |
| Library bled into voter bundle | LOW | Move imports under `lib/admin`; add an import-boundary test |
| Migration number clash with v2.20 | LOW | Renumber before merge; `yarn db:reset` locally; regenerate types |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| 1 Semantic edits with answers | P-Model, P-Edit | pgTAP for the multiple-choice bounds trigger; unit and E2E tests for the confirmation dialog |
| 2 Ranking freeze | P-Edit | pgTAP plus a component test of the add-choice path |
| 3 Delete side effects | P-Edit, P-Model | E2E for a delete during an open contestant session; FK-error mapping test |
| 4 Whole-column overwrite | P-IO (P-Model if RPC) | Round-trip and partial-locale tests |
| 5 Draft leakage | P-Model | pgTAP role matrix; E2E absence in voter and contestant apps |
| 6 Typo drafts and immutability | P-IO, P-Model | Preview test; transactional rollback pgTAP |
| 7 Client and file trust | P-Model, P-IO | Cross-project pgTAP; endpoint refusal tests |
| 8 CSV/Excel quirks | P-IO | Golden fixture files |
| 9 Flattening schema | P-IO | Schema module unit tests over `supportedLocales` |
| 10 Partial failure and scale | P-IO | All-errors report test; timing at 2,000 candidates |
| 11 Library adoption | P-Audit, P-Kit | Chunk check, CSS budget, svelte-check 0/0, admin axe project |
| 12 v2.20 collision | Cross-cutting | Boundary recorded in STATE.md; migration-number check before merge |

## Sources

- Codebase (HIGH): `apps/supabase/supabase/schema/103-questions.sql`, `105-answers.sql`, `011-validation-functions.sql` (ranking answer length rule, line 161), `302-rls.sql` (question and category policies), `500-external-id.sql`, `501-bulk-operations.sql`, `503-entity-rpcs.sql` (`upsert_answers` versioning), `504-admin-rpcs.sql` (`merge_question_custom_data`), `505-question-rpcs.sql` (`get_questions`), `110-admin-audit-log.sql`; `.claude/skills/database/rls-policy-map.md` (permission matrix); `packages/data/src/objects/questions/variants/singleChoiceOrdinalQuestion.ts`; `apps/frontend/src/lib/utils/viewTransition.ts`; `apps/frontend/src/lib/server/api/adapters/local/dataProvider/localServerDataProvider.ts`; `apps/frontend/src/app.css`; `.agents/code-review-checklist.md`; `CLAUDE.md`
- v2.20 research: `git show origin/feat/voter-production-readiness:.planning/workstreams/voter-production/research/PITFALLS.md` (Pitfalls 1 and 11) and that branch's `.planning/PROJECT.md` (front pages and top bar scope)
- [OWASP: CSV Injection](https://owasp.org/www-community/attacks/CSV_Injection) (MEDIUM, established guidance)
- [SheetJS advisory CVE-2023-30533](https://cdn.sheetjs.com/advisories/CVE-2023-30533.html), [SheetJS advisory CVE-2024-22363](https://cdn.sheetjs.com/advisories/CVE-2024-22363.html), [NVD CVE-2024-22363](https://nvd.nist.gov/vuln/detail/CVE-2024-22363), [SheetJS issue: publish 0.19.3 to npm](https://git.sheetjs.com/sheetjs/sheetjs/issues/2961) (MEDIUM–HIGH)
- Excel CSV behaviour (BOM, list separator by regional settings, leading-zero and date coercion): long-standing documented behaviour (MEDIUM; confirm with fixture files in P-IO)
- Component-library Svelte 5 status and Tailwind v4 `@source`/`node_modules` scanning: MEDIUM to LOW here; STACK research to confirm versions
