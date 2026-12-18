# Roadmap: OpenVAA

This file is the roadmap of the `admin-content` workstream (branch `feat/admin-content-editing`). It holds one milestone, v2.21. The roadmap at the top of `.planning/` and the other workstreams' roadmaps are not repeated here. Phase numbers are shared across the workstreams: 201 to 216 belong to earlier workstreams and 217 to 229 to v2.20 (workstream `voter-production`, `feat/voter-production-readiness`). **Phases 240 and up are reserved for `admin-content`**, so this milestone starts at 240 and does not continue from the highest phase number of the shared roadmap.

## v2.21 Admin App — Component Harmonisation & Question Editing

**Phases 240 to 248, planned, in five parallel waves (A to E).**

**Milestone goal:** an admin edits a project's questions and question categories in the Admin App, and moves them in and out in bulk as a table or JSON keyed by external ids, on Admin App components that share one consistent, accessible kit. The milestone has 36 requirements (KIT 6, MODEL 6, MANAGE 6, EDIT 6, IO 8, CLOSE 4) in 9 phases.

**Sources.** `REQUIREMENTS.md` in this directory is the source of truth; `research/SUMMARY.md` (with `STACK.md`, `FEATURES.md`, `ARCHITECTURE.md`, `PITFALLS.md`) is the research. SUMMARY's phase sketch (240–247) was the starting point; it is re-cut here by the operator rulings of 2026-12-12.

**Operator rulings that shape this roadmap (2026-12-12).**

- **D1 drafts:** a `draft` boolean on both `questions` and `question_categories`, default published; a question is public only when neither it nor its category is a draft. The checklist's "no per-row publication column" line is amended in the same change (Phase 242).
- **D2 formats:** CSV and JSON; XLSX is the final, separable plan of Phase 247.
- **D3 audit:** question and category edits are not audited. No phase touches `admin_audit_log`.
- **D4 library:** decided by the audit of Phase 240 on evidence; default native HTML + DaisyUI, at most headless `bits-ui`, never its Dialog.
- **D5 choices in CSV:** one JSON cell per row. JSON stays the lossless format. Partly amended 2026-12-15 (Phase 247 D-18): the JSON cell stays the layout for choice structure; per-choice label columns `choices.<id>.label.<locale>` are exported by default, under a Columns setting Default / All / None.
- **D6 import default:** new question rows are imported as drafts; updated rows keep their status; categories the file names but the project lacks are created as drafts. Amended 2026-12-15 (Phase 247 D-02/D-03): a new question or category row with `draft: false` is published when it passes 245's readiness checks, otherwise it is an error; a category auto-created from a missing reference is always a draft.
- **D7 no server dry run:** there is no `import_questions` RPC with a rolled-back dry run. The preview is built in the browser (parse + zod), re-validated on the server against the stored rows; the commit is one all-or-nothing `bulk_import` transaction whose refusal is reported in the admin's language. SUMMARY's Phase 243 is therefore cut down to the interchange format and the `bulk_import` link keys (Phase 244 here), and the import logic (merge, preview, draft categories, commit) lives in the import phase (247).

**Standing rules, inherited by every phase below.**

- The cardinal E2E rule holds: no failing E2E test, a test that did not run counts as failed, a void run is not evidence, and there is no known-flaky exemption. Within a phase, plans make targeted per-project runs (each new or rewritten test red first, then green, plus one targeted green run per affected project after the plan's last code commit) and record their per-project test-count deltas and title pins. **Every phase below changes product code, so every phase's final plan, or its verification, makes one complete full-suite run** judged against the last full run with the summed deltas (CLAUDE.md, operator ruling of 2026-11-09). The baseline at the branch's cut is `tests/e2e-runs/v2.19-debt-full`, 1027/1027 at `36e24477b`.
- Every user-facing string this milestone adds ships in all seven locales (`da, en, et, fi, fr, lb, sv`), in new namespaced Admin message files (`adminApp.questions.json`, `adminApp.import.json`, a kit file), never in `adminApp.common.json`, which v2.20 also edits.
- Every new or changed Admin surface passes the WCAG 2.1 AA axe gate; once Phase 241 lands, the admin axe E2E project covers it in light and dark scheme.
- A guard, test or check this milestone adds counts once it has been seen failing (a negative control).
- A schema change is an appended, numbered migration with `yarn db:types`, `yarn db:lint:sql`, the `migrations.manifest.json` entry and pgTAP tests for each new refusal. At most one migration per phase, written late; two phases of one wave that both append a migration take their numbers at merge, in wave order. A `bulk_import` change updates dev-seed's `permittedKeys` and its SQL-reading parity test in the same commit.
- Admin writes go through `requireAdminAction`, zod validation from `@openvaa/app-shared` and `SupabaseAdminWriter` on the admin's own session, never the service role; the database's triggers and RLS decide. The editor edits raw rows, never `DataRoot` objects.
- Comment hygiene and the Svelte 5 context destructuring rule apply to every touched file.

**Contact with v2.20 (`voter-production`, same base).**

- v2.20 owns the Admin front page (`routes/admin/(protected)/+page.svelte`, its FRONT-04), the shared top bar (`Header.svelte`, `Layout.svelte`, its BAR-01) and the Admin branding editor (its BRAND-05). This milestone does not restructure them: `AdminNav.svelte` gets only the two audit fixes (240) and the Questions entry (245), and the front page gets one card, added late in Phase 245.
- Kit components use DaisyUI semantic colours only, so v2.20's runtime branding reaches them (KIT-04).
- Migration numbers collide with v2.20's after `00026`; each phase re-checks both branches' `migrations/` before it closes, and Phase 248 re-checks after the last rebase (CLOSE-04). Rebases use `git rebase --onto <new-base> <old-base>`, the old base tip recorded in STATE.md.
- No editor settings are added to `app_settings` without coordination.

**UI hint.** Phases 240, 241, 245, 246 and 247 carry it.

## Phases

- [x] **Phase 240: Admin Component Audit and Library Decision** - Every Admin component and hand-written control is inventoried with its kit replacement, the `bits-ui` question is decided on evidence with a budget, and the two AdminNav defects are fixed (KIT-01, KIT-05)
- [x] **Phase 241: Admin Kit and Existing Pages Migrated** - The Admin kit exists with unit axe tests, the existing Admin pages use it, it takes runtime branding, and an admin axe E2E project scans every Admin page in both schemes (KIT-02, KIT-03, KIT-04, KIT-06) (completed 2026-12-13)
- [x] **Phase 242: Draft Questions and Categories** - Questions and categories carry a draft flag that hides them, and every question under a draft category, from voters, candidates and organization editors on every read path, while question editors still read them (MODEL-01, MODEL-02, MODEL-03, MODEL-04)
- [x] **Phase 243: Question Integrity Guards** - A question cannot name another project's category, multiple-choice bounds cannot be tightened past stored answers, answer counts are readable, and a stale save is refused as a conflict (MODEL-05, MODEL-06) (completed 2026-12-13)
- [x] **Phase 244: Question Interchange Format** - One versioned zod format in `@openvaa/app-shared` describes categories and questions by external id, `bulk_import` accepts its election and constituency references, and dev-seed loads a file in it (IO-01) (completed 2026-12-13)
- [x] **Phase 245: Category and Question Management** - An admin lists questions by category with filters and answer counts, manages categories, reorders, publishes and unpublishes, and deletes with stated consequences, reached from the Admin navigation and front page (MANAGE-01, MANAGE-02, MANAGE-03, MANAGE-04, MANAGE-05, MANAGE-06) (completed 2026-12-14)
- [x] **Phase 246: Question Editor** - An admin creates and edits a question of every type in every locale, with stable choice ids, answer-aware confirmations, localised refusals, conflict handling and an unsaved-changes guard (EDIT-01, EDIT-02, EDIT-03, EDIT-04, EDIT-05, EDIT-06) (completed 2026-12-15)
- [x] **Phase 247: Question Import and Export** - An admin exports JSON and CSV (and XLSX as the final, separable plan), previews an import's changes and errors, and commits it all-or-nothing with merge semantics and missing categories created as drafts (IO-02, IO-03, IO-04, IO-05, IO-06, IO-07, IO-08) (completed 2026-12-16)
- [x] **Phase 248: Question Management End to End — Sign-off and Docs** - E2E drives management, the editor and a CSV/JSON round trip and proves drafts never reach voters or candidates; strings, docs and skills are complete; the milestone closes on a green full run (CLOSE-01, CLOSE-02, CLOSE-03, CLOSE-04) (completed 2026-12-16)

## Parallel waves

A wave's phases have no dependency on each other and can run at the same time. A phase can start as soon as the phases on its **Depends on** line are complete; the waves are the earliest schedule when every phase takes the same time.

| Wave | Phases | Why they can run together | Overlap watched |
|------|--------|---------------------------|-----------------|
| A | 240, 242 | 240 reads the Admin UI and touches only `AdminNav.svelte`; 242 is schema, RLS, `get_questions`, the answer-write path and the two data providers. | None in files. 242 takes the milestone's first migration number. |
| B | 241, 243, 244 | 241 is `lib/admin/components/**` and the existing Admin pages; 243 the question triggers, an answer-count RPC and the version guard; 244 `@openvaa/app-shared`, `bulk_import`'s link keys and dev-seed. | 243 and 244 both append a migration and both touch question SQL (243 the triggers, 244 `bulk_import`); numbers are taken at merge, 243 first. |
| C | 245 | Needs the kit (241), drafts (242) and answer counts (243). | Adds the AdminNav entry and the front-page card; v2.20's front-page phase is re-checked first. |
| D | 246, 247 | 246 is the editor routes under `routes/admin/(protected)/questions/**`; 247 the import and export routes and `lib/admin/questions/` import code. | Both extend `SupabaseAdminWriter` and `adminApp.questions.json`; plans name the methods and keys each owns. |
| E | 248 | Needs every phase. | — |

## Phase Details

### Phase 240: Admin Component Audit and Library Decision
**Goal**: The kit's scope and the external-library question are settled on measured evidence before any kit component is built, and the two navigation defects the audit finds are gone.
**Depends on**: Nothing (first phase)
**Requirements**: KIT-01, KIT-05
**Success Criteria** (what must be TRUE):
  1. An audit record lists every component and hand-written control on the Admin App's pages (`routes/admin/**`, `lib/admin/**`), and for each pattern the kit component that replaces it; a reader can find any Admin control in it.
  2. The `bits-ui` decision (adopt for named controls, or none) is written with the evidence behind it and a CSS and voter-bundle budget; if adopted, the ESLint boundary limiting it to `lib/admin/components/**` is decided and its Dialog/AlertDialog is excluded.
  3. An admin sees the "Jobs Monitoring" navigation label in their own locale, in all seven locales, and the navigation no longer offers a link to the missing factor-analysis page.
  4. The v2.20 boundary (front page, top bar, `adminApp.common.json`, migration numbers) is recorded in STATE.md with a single owner per shared file, and the phase closes on a green full E2E run.
**Plans**: 3 plans
- [x] 240-01-PLAN.md — AdminNav jobs label from `adminApp.jobs.title` (7 locales), factor-analysis links removed from nav and front page, `menu:` E2E test red then green (wave 1)
- [x] 240-02-PLAN.md — 240-AUDIT.md inventory by pattern, measured app.css/voter-chunk baseline, bits-ui verdict, components skill note (wave 2)
- [x] 240-03-PLAN.md — v2.20 ownership table in STATE.md, phase full E2E run (wave 3)
**UI hint**: yes

### Phase 241: Admin Kit and Existing Pages Migrated
**Goal**: The Admin App's pages share one consistent, accessible kit that takes a project's runtime branding, and no Admin page assembles its own controls.
**Depends on**: Phase 240
**Requirements**: KIT-02, KIT-03, KIT-04, KIT-06
**Success Criteria** (what must be TRUE):
  1. The kit in `apps/frontend/src/lib/admin/components/` offers a form field with label, hint and error; a localized field across the project's locales; an error summary; a native `<dialog>` dialog and a confirm dialog with type-to-confirm; a persistent `aria-live` status banner; an empty state; and pagination and sorting on `AdminTable`, each with a unit test that includes an axe check.
  2. An admin moving through the existing Admin pages meets one button, input and select style and kit dialogs everywhere; a check finds no raw `btn`/`input`/`select` markup outside the kit and no hand-assembled dialog.
  3. Kit components change colour with a project's DaisyUI theme variables (semantic colours only); any external library is importable only from `lib/admin/components/**`, a lint rule refuses it elsewhere (seen failing), and the voter app's chunks and global CSS are unchanged by it.
  4. An E2E axe project scans every Admin App page in light and dark scheme and reports no violation, and the phase closes on a green full E2E run.
**Plans**: 11 plans in 7 waves (241-11 a verification gap closure), run one at a time in the worktree `/home/user/wt-241`

Plans:
- [x] 241-01-PLAN.md — phase scripts (`e2e-hold.sh`, `project-pins.mjs`, `testid-diff.sh`), `adminApp.kit.json` in 7 locales, FormField, CheckboxGroup, LocalizedField, ErrorSummary (wave 1)
- [x] 241-02-PLAN.md — StatusBanner, EmptyState, the KIT-03 markup guard `assert-admin-kit-markup.mjs` (wave 1)
- [x] 241-03-PLAN.md — AdminDialog and ConfirmDialog (wave 2)
- [x] 241-04-PLAN.md — AdminTable sorting, Pagination, empty state (wave 2)
- [x] 241-05-PLAN.md — contestant list and pending-tasks list on the kit (wave 3)
- [x] 241-06-PLAN.md — the four Pending-tasks dialog components on the kit (wave 3)
- [x] 241-07-PLAN.md — question-info, argument-condensation and jobs pages on the kit; JobDetails and FeatureJobs localized (retro review I18N-1, its FeatureJobs/JobDetails half) (wave 3)
- [x] 241-08-PLAN.md — contestant page and its components on the kit (wave 4)
- [x] 241-09-PLAN.md — `admin-a11y-scan` E2E project, markup guard in `lint:check`, admin-kit skill reference (wave 5)
- [x] 241-10-PLAN.md — phase full E2E run `241-full` (wave 6)
- [x] 241-11-PLAN.md — gap closure from verification: LanguageSelector on the kit's select field (KIT-03 one select style; WCAG 2.5.3 label in name), targeted admin-access + admin-a11y-scan (wave 7)
**UI hint**: yes

### Phase 242: Draft Questions and Categories
**Goal**: A question or category can exist as a draft that no voter, candidate or organization editor ever sees, while existing writers keep publishing unchanged.
**Depends on**: Nothing (database work, parallel with Phase 240)
**Requirements**: MODEL-01, MODEL-02, MODEL-03, MODEL-04
**Success Criteria** (what must be TRUE):
  1. `questions` and `question_categories` carry a draft flag defaulting to published: `bulk_import`, the dev-seed templates and the E2E datasets publish exactly as before, and the full E2E run is green with no change to their fixtures.
  2. A draft question, and every question in a draft category, is absent for anonymous voters, candidates and organization editors through the read policies, `get_questions`, the Supabase data provider and the server-side local adapter; a pgTAP matrix over anon, candidate, party editor, project editor, project admin and another project's admin proves it, and the voter app never meets a question whose category is missing.
  3. A holder of `project.edit_questions` reads draft questions and categories through their own session, yet an admin signed in and viewing the voter app sees exactly the questions an anonymous voter sees (`get_questions` excludes drafts for every caller). The Admin App has no voter-preview route today; MODEL-03's "voter preview" is read as the voter app viewed by a signed-in admin.
  4. Saving an answer to a draft question is refused by the database; answers stored before a question returned to draft are still there after it is published again.
  5. `.agents/code-review-checklist.md`'s "no per-row publication column" line is amended in the same change (drafts are an editorial state; public visibility otherwise stays the section-3.4 all-of rule), and the phase closes on a green full E2E run.
**Plans**: 3 plans
- [x] 242-01-PLAN.md — draft columns, RLS via SECURITY DEFINER helpers, get_questions, OV011 answer refusal, migration + pgTAP (wave 1)
- [x] 242-02-PLAN.md — server-side local adapter drops drafts and dangling-category questions (wave 1)
- [x] 242-03-PLAN.md — database skills, v2.20 number re-check, full E2E run (wave 2)

### Phase 243: Question Integrity Guards
**Goal**: The database refuses the question edits that would corrupt references or stored answers, and an admin can see how many answers an edit touches and is protected from overwriting another admin's work.
**Depends on**: Phase 242 (same question schema files and pgTAP suites; its migration follows 242's)
**Requirements**: MODEL-05, MODEL-06
**Success Criteria** (what must be TRUE):
  1. Saving a question that names a category of another project is refused by the database, by UUID and by external id, pinned by pgTAP.
  2. Tightening a multiple-choice question's selection bounds so that stored answers would break them is refused, as it already is for ranking questions; a pgTAP test shows the refusal and the allowed loosening.
  3. For any question, an admin's session reads how many candidates and how many parties have answered it.
  4. A save carrying a stale version of a question or category is refused as a conflict instead of overwriting another admin's newer edit, and the phase closes on a green full E2E run.
**Plans**: 2 plans
- [x] 243-01-PLAN.md — pgTAP 79 red first; category tenancy trigger (23514), multiple-choice "newly broken" bounds refusal (OV012), `admin_question_answer_counts`, `enforce_row_version` (OV007); migration 00028, types, targeted E2E (wave 1)
- [x] 243-02-PLAN.md — database skill listings, todo for multiple-choice answer bounds at write, 00028/79/OV012 re-check against v2.20, v2.18 and 244, full E2E run `243-full` (wave 2)

### Phase 244: Question Interchange Format
**Goal**: Questions and categories have one versioned, tested interchange format keyed by external ids that the import, the export and dev-seed all share.
**Depends on**: Phase 242 (the format carries the draft flag)
**Requirements**: IO-01
**Success Criteria** (what must be TRUE):
  1. A zod schema in `@openvaa/app-shared`, with a format version, describes question categories and questions of every type, every reference (a question's category, elections, constituencies) given by external id; a file naming a UUID reference or an unknown version is refused with a coded error.
  2. `bulk_import` accepts the format's election and constituency references by external id, with dev-seed's `permittedKeys` parity test updated in the same commit.
  3. The format's table form flattens to one row per question or category with one column per localized field and locale and choices in one JSON cell, and unflattens back; round-trip tests per question type, with info sections and `custom_data` present, show no loss.
  4. The CSV reader (BOM, CRLF, `,` and `;` delimiters) lives in `@openvaa/app-shared` and returns error codes, not English strings; dev-seed loads a file in the format into a project, and the phase closes on a green full E2E run.
**Plans**: 5 plans
- [x] 244-01-PLAN.md — v1 zod schema, error codes, version-first coded parse, per-type preflight, mappers to bulk_import items and from stored rows (wave 1)
- [x] 244-02-PLAN.md — bulk_import scope link keys `elections`/`constituencies` on question items, migration 00029 + pgTAP 80, dev-seed `BULK_IMPORT_LINK_KEYS` parity, targeted E2E (wave 2; starts only once 243-01's 00028 is on origin)
- [x] 244-03-PLAN.md — CSV reader moved to app-shared with codes, table flatten/unflatten with per-type round trip, package-root export, bundle measurement, voter-journey (wave 3)
- [x] 244-04-PLAN.md — dev-seed fan-out suppression and Pass 0 conflict guard, interchange `.json`/`.csv` loader with prefix, enum parity, live integration test, targeted E2E (wave 4)
- [x] 244-05-PLAN.md — database/data skills, number re-check against v2.20, v2.18 and 243, phase full E2E run 244-full (wave 5)

### Phase 245: Category and Question Management
**Goal**: An admin oversees and organises a project's questions and categories in the Admin App: lists, categories, order, publication and deletion.
**Depends on**: Phase 241, Phase 242, Phase 243
**Requirements**: MANAGE-01, MANAGE-02, MANAGE-03, MANAGE-04, MANAGE-05, MANAGE-06
**Success Criteria** (what must be TRUE):
  1. An admin opens question management from the Admin navigation and the front page and sees the project's questions grouped by category, filters them by election, constituency, entity type, category type and draft state, and sees each question's answer count.
  2. An admin creates, edits and deletes a question category, filling every localized field in every project locale.
  3. An admin reorders categories and questions both by dragging and by keyboard alone, and after a reload the new order stands; a failed save leaves the old order whole.
  4. An admin publishes and unpublishes a question or category; publishing an unready item (missing names, choices or translations) is refused with the reason, and publishing a draft category states how many questions it makes public.
  5. Deleting a question names how many answers it removes, requires type-to-confirm and offers unpublishing instead; deleting a category that still holds questions is impossible and the dialog says why. An `admin-questions` E2E project covers these flows, mutating only rows it owns, and the phase closes on a green full E2E run.
**Plans**: 14 plans
Plans:
- [x] 245-01-PLAN.md — precondition, phase scripts and fixed baseline (`restack-full` + review-session deltas), the `adminApp.questions` catalogue in 7 locales
- [x] 245-02-PLAN.md — app-shared row/payload schemas, external id, list query, readiness and list model (TDD)
- [x] 245-03-PLAN.md — PostgREST OV007 probe, admin writer reads and writes for questions and categories
- [x] 245-04-PLAN.md — `admin-questions` E2E project, data, fixture by literal path, red `list:`/`filters:` tests, plan gates
- [x] 245-05-PLAN.md — reorder model, zone drag attachment and ReorderControls
- [x] 245-06-PLAN.md — the questions list load with `ROUTE.AdminAppQuestions` and its pageview entry; list scans and a11y-scan entry seen red; plan gates
- [x] 245-07-PLAN.md — status cell, category sections and the questions list page with filters and answer counts; green runs
- [x] 245-08-PLAN.md — publish and unpublish of questions and categories with readiness refusals
- [x] 245-09-PLAN.md — delete question (type-to-confirm, answer count, unpublish instead) and delete category
- [x] 245-10-PLAN.md — category form module and the create/edit routes' server side
- [x] 245-11-PLAN.md — category create and edit pages, list links and created banner
- [x] 245-12-PLAN.md — `admin_reorder_questions` RPC with row-count guard, migration 00036, pgTAP 83 [db]
- [x] 245-13-PLAN.md — reorder mode (keyboard and drag, one-transaction save, stale and leave paths)
- [x] 245-14-PLAN.md — AdminNav and front-page entries, bundle check, full E2E run `245-full`
**UI hint**: yes

### Phase 246: Question Editor
**Goal**: An admin creates and edits any question, of any type and in every locale, without silently changing what candidates' stored answers mean.
**Depends on**: Phase 245 (routes, writer methods, list), Phase 243 (version guard, bounds refusal, answer counts)
**Requirements**: EDIT-01, EDIT-02, EDIT-03, EDIT-04, EDIT-05, EDIT-06
**Success Criteria** (what must be TRUE):
  1. An admin creates and edits a question of every question type, each with its own fields (choices, scale, bounds, ranking settings); choices are edited with stable ids and an explicit `normalizableValue`, and reordering choices changes neither.
  2. An admin edits every localized field in every project locale and sees each missing translation before publishing; a new question gets an external id on creation that is read-only afterwards; election, constituency, entity-type and category assignment are editable, and `custom_data` written by the admin jobs survives a save.
  3. Changing an answered question's type, category type, choice meaning or scope asks for confirmation naming the answer count; an edit the database refuses appears as a localised message that names no candidate.
  4. Leaving the editor with unsaved changes asks first, and a save that conflicts with another admin's newer edit offers to reload the current version. The `admin-questions` E2E project drives the editor, and the phase closes on a green full E2E run.
**Plans**: 18 plans (one per wave; plans run one at a time)
Plans:
- [x] 246-01-PLAN.md — phase scripts, 245-full baseline, number check, editor catalogue in seven locales
- [x] 246-02-PLAN.md — fractional order-key utility in app-shared; DataRoot orders questions category-first
- [x] 246-03-PLAN.md — sort_order schemas loosened, editor row schema, interchange number codec
- [x] 246-04-PLAN.md — [db] migration 00037: double-precision keys and the keyed reorder RPC; writer moves only changed rows
- [x] 246-05-PLAN.md — question form model: field-name contract, parse, validate, diff, choice and external ids
- [x] 246-06-PLAN.md — semantic diff and the change-list component
- [x] 246-07-PLAN.md — writer: editor read, create, save; OV012 refusal key
- [x] 246-08-PLAN.md — ChoiceEditor and TypeSettings components
- [x] 246-09-PLAN.md — editor server logic: load, save, create with server-side confirm re-check
- [x] 246-10-PLAN.md — QuestionForm: sections, readiness, confirmation, conflict, refusals, leave guard
- [x] 246-11-PLAN.md — edit route and its E2E coverage
- [x] 246-12-PLAN.md — answer-aware confirmation, OV012 refusal and leave guard E2E
- [x] 246-13-PLAN.md — create route, created banner and create E2E
- [x] 246-14-PLAN.md — list entry points, entry-point E2E and the editor's Admin App scan entry
- [x] 246-15-PLAN.md — gates, bundle measurement, number check, full-run expectation through 246-14
- [x] 246-16-PLAN.md — D-15: a filled-in choice-label translation is not a semantic change
- [x] 246-17-PLAN.md — D-14: [package] app-shared built as separate modules; voter bundle re-measured
- [x] 246-18-PLAN.md — gates after the last code commit, number re-check, full E2E run 246-full
**UI hint**: yes

### Phase 247: Question Import and Export
**Goal**: An admin moves a project's questions and categories out and back in as JSON or a spreadsheet table, seeing exactly what an import will change before anything is written.
**Depends on**: Phase 244 (format, link keys, CSV reader), Phase 245 (routes, list, writer)
**Requirements**: IO-02, IO-03, IO-04, IO-05, IO-06, IO-07, IO-08
**Success Criteria** (what must be TRUE):
  1. An admin exports the project's questions and categories as JSON, losslessly, and as CSV with one row per item, one column per localized field and locale and choice structure in one JSON cell (per-choice label columns by default, D-18), with formula-like cells neutralised; importing an unchanged export reports no changes and writes nothing.
  2. An admin imports a CSV saved by Nordic Excel (byte-order mark, `;` delimiters) or a JSON file and sees a preview of rows to create, update and leave alone, the field-level changes and every row's errors; nothing is written until a valid preview is committed.
  3. An import upserts by external id: absent columns and empty cells leave stored values unchanged, localized fields and `custom_data` are merged with the stored row, new questions arrive as drafts unless the file says `draft: false` and the question is ready (D-02; a new category row likewise, D-03) and updated rows keep their status.
  4. A question naming a category external id the project lacks creates that category as a draft in the same transaction; the preview lists each such category with the closest existing external id. The server re-validates the normalised data, stamps the project and accepts only external-id references, and a refused commit writes nothing and is reported in the admin's language.
  5. As the phase's final, separable plan, an admin exports and imports XLSX in the same column layout as CSV, with the reader and writer lazy-loaded in the browser and never npm `xlsx`. The phase closes on a green full E2E run.
**Plans**: 16 plans (one per wave; plans run one at a time)
Plans:
- [x] 247-01-PLAN.md — phase scripts, 246-full baseline, migration/pgTAP numbers, planning-record amendments; D-20 BODY_SIZE_LIMIT 16M; `adminApp.import` catalogue in 7 locales
- [x] 247-02-PLAN.md — [package] clear token, cell escape, new codes, tab files; table escape, decimal comma, patch mode
- [x] 247-03-PLAN.md — [package] dotted-path columns and the Columns setting; patch-mode row reader; round trips
- [x] 247-04-PLAN.md — [package] patch schemas and `parseQuestionImportJson` / `parseQuestionImportTable`
- [x] 247-05-PLAN.md — voter-safety rule extracted, closest external id, merge and field changes
- [x] 247-06-PLAN.md — the shared import planner: contract types, core plan, policy (status, order, auto categories, notices, semantics)
- [x] 247-07-PLAN.md — [db] pgTAP red first, then migration: answer-fit helper and check, `admin_import_questions` wrapper
- [x] 247-08-PLAN.md — writer reads and import RPC; `exportQuestions`, `checkImport`, `commitImport` actions
- [x] 247-09-PLAN.md — reading import files, writing export files, every code to a localized message
- [x] 247-10-PLAN.md — ImportSummary, ImportChangeTable, ImportRow
- [x] 247-11-PLAN.md — Export dialog, import session, Import dialog with preview, acknowledgement, stale and refusal handling
- [x] 247-12-PLAN.md — toolbar and dialogs on the question list; E2E page object; JSON/CSV round trips, Nordic CSV, formula cells
- [x] 247-13-PLAN.md — E2E: merge and clear, errors, auto categories, status and ordering rules
- [x] 247-14-PLAN.md — E2E: acknowledgement, answer fit, stale, absent rows; light/dark axe scans of every dialog state
- [x] 247-17-PLAN.md — D-21: export and the import check leave out stored text in unserved locales with a notice; the commit keeps it (ran after 247-14, before 247-15)
- [x] 247-15-PLAN.md — IO-08 XLSX: human-verified packages at exact pins, lazy reader/writer, round trip (has checkpoint)
- [x] 247-16-PLAN.md — gates after the last code commit, number and bundle re-check, full E2E run 247-full
**UI hint**: yes

### Phase 248: Question Management End to End — Sign-off and Docs
**Goal**: The milestone is proven end to end, documented, and closed on a green full suite with the v2.20 boundary intact.
**Depends on**: Phase 240, Phase 241, Phase 242, Phase 243, Phase 244, Phase 245, Phase 246, Phase 247
**Requirements**: CLOSE-01, CLOSE-02, CLOSE-03, CLOSE-04
**Success Criteria** (what must be TRUE):
  1. An E2E project drives category and question management, the editor and a CSV and JSON round trip, mutating only rows it owns; voter and contestant E2E specs prove a draft question, and a question in a draft category, never appears to a voter or a candidate.
  2. Every user-facing string the milestone added exists in all seven locales in the namespaced Admin message files; no Admin page shows an English literal in fi or sv.
  3. The docs site and the project skills (`database`, `components`, and wherever the draft rule and the interchange format belong) describe question management, the interchange format and the draft rule.
  4. After the last rebase, the migration numbers and the v2.20 boundary are re-checked against `feat/voter-production-readiness`, and one complete full E2E run (`tests/scripts/e2e-run.sh`, not void) is green with 0 failed and 0 did-not-run, judged against the last full run with the milestone's summed test-count deltas.
**Plans**: 17 plans (7 + 10 UAT gap-closure)
- [x] 248-01-PLAN.md — perm-chain triad `perm-question-drafts` (first chain entry): drafts never reach a voter or a candidate, published siblings do, admin publish/unpublish reaches the voter (wave 1)
- [x] 248-02-PLAN.md — `assert:admin-literals` guard in `lint:check`, the eight Admin `error()` messages translated, front-page Jobs label exception recorded (wave 2)
- [x] 248-03-PLAN.md — fi/sv rendered English scan with three `locale:` tests, tool banners from the catalogue (wave 3)
- [x] 248-04-PLAN.md — remove `checkImport`'s unused `refusals` contract, fi/sv review sheets, 248-HUMAN-UAT.md (wave 4)
- [x] 248-05-PLAN.md — docs site: Admin App Questions section, question interchange format page, draft key and `admin_import_questions` (wave 5)
- [x] 248-06-PLAN.md — database skill (00039, pgTAP 84), components and data skills, app-shared README (wave 6)
- [x] 248-07-PLAN.md — number and v2.20 boundary re-check, gates, full run `248-full` against `247-full` + deltas, milestone close readiness (wave 7)
- [x] 248-08-PLAN.md — gap closure: full-width Admin shell and the `AdminPage` frame; content full width, prose at reading width (UAT gaps 1, 2) (wave 1)
- [x] 248-09-PLAN.md — gap closure: kit `FormActions`, dismissible `StatusBanner`, `localeNames` helper, message-surface inventory (UAT gaps 5, 6, 7 foundations) (wave 1)
- [x] 248-10-PLAN.md — gap closure, optional side finding: `docker-compose.dev.yml` Supabase address default and docs (wave 1)
- [x] 248-11-PLAN.md — gap closure: language names in the UI locale across question management (UAT gap 7) (wave 2)
- [x] 248-12-PLAN.md — gap closure: language selector and account language in the UI locale; shared `lang.*` exception recorded (UAT gap 7) (wave 2)
- [x] 248-13-PLAN.md — gap closure: question editor on `FormActions` — idle Save, Cancel, sticky row, messages and error summary above Save, stable announcer (UAT gaps 3–6) (wave 3)
- [x] 248-14-PLAN.md — gap closure: contestant fields, generate forms, result report and login error (UAT gaps 5, 6 app-wide) (wave 3)
- [x] 248-15-PLAN.md — gap closure: import dialog fits its content with actions and Commit's reason in view, no Choose another file, marked Needs confirmation (UAT gaps 8–10) (wave 4)
- [x] 248-16-PLAN.md — gap closure: category editor and reorder mode on `FormActions` (UAT gaps 3–6 carried) (wave 5)
- [x] 248-17-PLAN.md — gap closure: skills and docs, gates, full run `248-gaps-full` against `248-full` + deltas, operator re-check of UAT 3 and 4 (wave 6)

## Coverage

| Category | Requirements | Phase |
|----------|--------------|-------|
| KIT | KIT-01, KIT-05 | 240 |
| KIT | KIT-02, KIT-03, KIT-04, KIT-06 | 241 |
| MODEL | MODEL-01, MODEL-02, MODEL-03, MODEL-04 | 242 |
| MODEL | MODEL-05, MODEL-06 | 243 |
| IO | IO-01 | 244 |
| MANAGE | MANAGE-01 to MANAGE-06 | 245 |
| EDIT | EDIT-01 to EDIT-06 | 246 |
| IO | IO-02 to IO-08 | 247 |
| CLOSE | CLOSE-01 to CLOSE-04 | 248 |

36 of 36 v1 requirements mapped, each to exactly one phase.

## Research flags for planning

- **240:** measure the component inventory and the CSS and voter-chunk budget.
- **242:** draft RLS through the category (inline `EXISTS` or a SECURITY DEFINER helper); whether `DataRoot` throws on the Supabase path for a dangling category.
- **243:** version guard on `version` or `updated_at`; confirm the cross-project category reference by pgTAP first.
- **246:** per-type rules and the mapping of trigger refusals to localised messages.
- **247:** Excel coercion fixtures (fi-FI `;` BOM file, multiline `info`, `007` ids, formula injection); merge-before-write against stored rows; the cost of `validate_question_type_change` on a 200-question import against 2,000 candidates; XLSX behaviour of `read-excel-file`/`write-excel-file` under the 7-day age gate.

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 240. Admin Component Audit and Library Decision | v2.21 | 3/3 | Complete | 2026-12-13 |
| 241. Admin Kit and Existing Pages Migrated | v2.21 | 11/11 | Complete    | 2026-12-13 |
| 242. Draft Questions and Categories | v2.21 | 3/3 | Complete | 2026-12-13 |
| 243. Question Integrity Guards | v2.21 | 2/2 | Complete    | 2026-12-13 |
| 244. Question Interchange Format | v2.21 | 5/5 | Complete    | 2026-12-13 |
| 245. Category and Question Management | v2.21 | 14/14 | Complete | 2026-12-14 |
| 246. Question Editor | v2.21 | 18/18 | Complete   | 2026-12-15 |
| 247. Question Import and Export | v2.21 | 17/17 | Complete   | 2026-12-16 |
| 248. Question Management End to End — Sign-off and Docs | v2.21 | 17/17 | Plans complete; operator re-check of UAT 3 and 4 pending | 2026-12-18 |
