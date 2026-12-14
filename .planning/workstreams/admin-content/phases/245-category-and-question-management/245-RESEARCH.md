# Phase 245: Category and Question Management - Research

**Researched:** 2026-12-13
**Domain:** SvelteKit 2 Admin App pages (form actions, Svelte 5 runes) over Supabase/PostgREST with RLS; one appended Postgres migration (a reorder RPC); Playwright E2E in a shared, concurrently-read project
**Confidence:** HIGH for the data layer and the database behaviour (read in the tree and measured on the local database in a rolled-back transaction); MEDIUM for E2E isolation (reasoned from the config and the specs, not run)

## Summary

The UI is settled by `245-UI-SPEC.md` (approved). The implementation behind it needs **no new package**, **one migration** (`00036`, one SECURITY INVOKER RPC that writes the whole new order in one transaction, with a new refusal `OV013`), **one new pgTAP file** (`83`), a set of `SupabaseAdminWriter` methods, two admin routes (the list `R/questions` and the category page `R/questions/categories/{new,[categoryId=uuid]}`), a phase-owned module directory `lib/admin/questions/`, one message file in seven locales, and one new E2E project `admin-questions` plus +2 scans in `admin-a11y-scan`.

Everything except the reorder can be written as plain table writes on the admin's own session, because the database already decides: RLS admits `project.edit_questions` for insert/update/delete on both tables and for reading drafts; `enforce_row_version` refuses a stale `updated_at` with `OV007`; a non-empty category's delete is refused by the foreign key (`23503`); and a question delete strips the answers from every entity in the same statement. I verified the last three, and the answer count RPC, on the local database (at `00035`) as a project admin in a rolled-back transaction. Reorder is the exception: PostgREST cannot update many rows to different values in one request without an RPC (its upsert path would need every NOT NULL column for the insert arm), and MANAGE-03 asks for one transaction that is refused as a whole.

The hard part is **E2E isolation, not code**. The E2E project is shared with voter specs that count categories (`voter-journey` expects exactly 5 category checkboxes) and with perm datasets that are seeded later in the same project. So the `admin-questions` spec must never make an owned question visible to voters. It must also never leave a base row's `sort_order` changed, because base rows have `NULL` `sort_order` today and a reorder save numbers every row. The research below gives a design that meets "mutating only rows it owns" in effect: every question write happens inside a draft category, answer counts with n>0 are asserted on a base question whose dialog is cancelled, and base `sort_order` values are restored after the run.

**Primary recommendation:** Add `public.admin_reorder_questions(p_project_id uuid, p_order jsonb)` (INVOKER, `user_can` gate first, set-equality check with `OV013`, writes only rows whose position changes, question positions numbered across the whole project in category order). Do every other write as a version-guarded table write through new `SupabaseAdminWriter` methods called from `adminFormAction` form actions. Gate publishing in TypeScript (`readiness.ts`, re-checked on the server against the row the action re-reads), never in the database.

<user_constraints>
## User Constraints (from CONTEXT.md)

There is **no `245-CONTEXT.md`**: the phase ran non-interactively and the operator is away. The binding inputs are the operator rulings in `REQUIREMENTS.md`, the standing rules in `ROADMAP.md`, the v2.20 ownership table in `STATE.md` and the approved `245-UI-SPEC.md`. They are restated here so the planner honours them as locked.

### Locked Decisions
- **D1 drafts:** a `draft` flag on both `questions` and `question_categories`, default published; a question is public only when neither it nor its category is a draft. (Built in 242; `00033`.)
- **D3 audit:** question and category edits are not audited in v2.21; no phase touches `admin_audit_log`.
- **D4 library:** none (Phase 240 verdict). No `bits-ui`, no new dependency.
- **D6 import default (used here as the creation default):** new categories are created as drafts.
- Admin writes go through `requireAdminAction`/`adminFormAction`, zod validation from `@openvaa/app-shared`, and `SupabaseAdminWriter` on the admin's own session, **never the service role**; the database's triggers and RLS decide. The editor edits raw rows, never `DataRoot` objects.
- A schema change is an appended, numbered migration with `yarn db:types`, `yarn db:lint:sql`, the `migrations.manifest.json` entry and pgTAP tests for each new refusal. **At most one migration per phase, written late.** A `bulk_import` change updates dev-seed `permittedKeys` in the same commit (not needed here).
- Every user-facing string ships in all seven locales (`da, en, et, fi, fr, lb, sv`) in a namespaced file (`adminApp.questions.json`), **never** in `adminApp.common.json` (v2.20 owns it).
- Every new Admin surface passes the WCAG 2.1 AA axe gate and joins the admin axe E2E project in light and dark scheme.
- A guard, test or check counts once seen failing (a negative control).
- **v2.20 boundary:** `AdminNav.svelte` gets one Questions `NavItem`; the Admin front page (`R/+page.svelte`, v2.20's FRONT-04) gets **one** entry, added **late in the phase** after re-fetching `origin/feat/voter-production-readiness` and diffing that file; `Header.svelte`, `Layout.svelte`, `adminApp.common.json` and `app_settings` keys are not touched.
- **E2E (CLAUDE.md, operator ruling 2026-11-09):** within the phase, targeted one-project runs (each new/rewritten test red first, then green; one targeted green run per affected project after a plan's last code commit; per-project deltas and title pins recorded); the phase's final plan makes one complete full run, judged against the last full run `restack-full` (1044/1044) with the summed deltas. No flaky exemptions; "did not run" is a failure; a void run is not evidence.
- **Parallel review session:** files under edit right now must not be planned for change: job UI (`lib/admin/components/jobs/**`, `jobStore.type.ts`), `R/argument-condensation/**`, `R/question-info/**`, factor-analysis remnants, `languageFeatures/LanguageSelector`, AdminPager remnants. STATE.md: Phase 245 *execution* waits for that session's 8 fixes.
- **UI contract:** `245-UI-SPEC.md` is approved; Q-01 … Q-21 are written in at their recommended options. The planner implements the contract and does not reopen it.

### Claude's Discretion
- The server shape of the reorder write (UI-SPEC "What reading could not establish"): settled below.
- Module and method names, plan split, E2E data design.

### Deferred Ideas (OUT OF SCOPE)
- Question create/edit (Phase 246: `questions/new`, `questions/[questionId]`, the Edit link, the unsaved-changes guard, OV012 messages); import/export (247); audit trail (D3); moving a question to another category by drag (Q-07); sorting/paginating the list (Q-03/Q-04); category colour and image; any change to kit components or shared `lib/components/**`.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| MANAGE-01 | List grouped by category; filters by election, constituency, entity type, category type, draft state; answer counts | Draft-inclusive reads through `scopedFrom` under the `project.edit_questions` RLS arm (§ Data access); `admin_question_answer_counts` has no frontend consumer yet, so 245 adds the first (§ Answer counts); pure `listModel.ts` filter semantics; base dataset has 2 elections and constituencies, so both conditional filters render in E2E |
| MANAGE-02 | Create, edit, delete categories in every project locale | Insert/update/delete RLS on `question_categories` = `project.edit_questions`; version guard `OV007` measured; `mergeLocalizedField` reuse; server-generated **non-UUID** external id (Pitfall 4) |
| MANAGE-03 | Reorder by drag and keyboard, one transaction, failed save leaves old order whole | New RPC `admin_reorder_questions` + `OV013` (migration `00036`, pgTAP `83`); `RankingInput`/`createLiveAnnouncer` interaction pattern; `AdminTable` keys rows by `rowId`, so in reorder mode key by position (Pitfall 6) |
| MANAGE-04 | Publish/unpublish; unready refused with reason; draft category publish states its count | `readiness.ts` (TS, client + server re-check); publish = `draft` write with the server's own read version; count = non-draft questions of the category |
| MANAGE-05 | Delete question names answer count, type-to-confirm, unpublish instead; non-empty category cannot be deleted | Measured: admin-session `DELETE` cascades answer keys out of candidates; category delete with questions → `23503`; `ConfirmDialog typeToConfirm` |
| MANAGE-06 | AdminNav and front page link to question management | One `NavItem` (AdminNav is admin-content's); one front-page `Button` after v2.20 re-check; route constants + `pageviewRoutes.ts` registration |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- E2E hard rule: failing/flaky/did-not-run = failure; targeted runs per plan, full run at the phase's end; void runs (exit 8) are re-run under a new `--run-dir`. Before any E2E or `yarn db:*`, the stack must be up (`openvaa-stack-up` in this cloud box; it is up now). `E2E_SLOW_HOST=1`: 3 workers, 180 s per test.
- TypeScript strictly; no `any`. Comment hygiene: no historical narrative, no `.planning/` paths, `D-NN` ids or plan numbers in code comments; TSDoc on exported symbols. `hygiene-grep-report.sh --assert-clean` gates it.
- Svelte 5 context rule: never destructure reactive accessors (`ctx.locale`, `ctx.appSettings`, `ctx.dataRoot`, …); `t` and `getRoute` are stable and may be destructured.
- Svelte warning acceptance format `// svelte-warning: accepted — <reason>`.
- Localization: every user-facing string in all locales; WCAG 2.1 AA.
- After a schema change: `yarn db:types`, `yarn db:lint:sql`, manifest line, `yarn check:schema-equivalence`, `assert:migrations-frozen`.
- Path aliases with explicit extensions (`#lib/...ts`).
- Check work against `.agents/code-review-checklist.md`.
- Admin kit markup guard (`scripts/assert-admin-kit-markup.mjs`, part of `yarn lint:check`): no `<button`, `<select`, `<textarea`, non-hidden `<input`, `<dialog`, `btn` class, `alert(` outside the seven kit directories, over `routes/admin/**`, `lib/admin/**` and `AdminNav.svelte`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Authorization of every write | Database (RLS `project.edit_questions`, `user_can`) | Frontend server (`adminFormAction` gate first) | Admin writes run on the admin's own session; the server gate answers 401/403 cleanly, the database decides |
| Draft-inclusive reads (list, category page) | API (PostgREST tables under RLS) | Frontend server load | `get_questions` excludes drafts for every caller; drafts are read from the tables directly |
| Answer counts | Database RPC `admin_question_answer_counts` | Frontend server load | Already built in 243; aggregate over entity JSONB belongs in SQL |
| Reorder in one transaction, refused whole | Database RPC (new) | Frontend server action | PostgREST has no multi-row update with per-row values; atomicity needs one function |
| Stale-write refusal (category edit, publish) | Database trigger `enforce_row_version` (`OV007`) | Frontend server action maps `OV007` → `changed` | Already built in 243 |
| Non-empty category delete refusal | Database FK (`23503`) | UI explains before trying (D3b) | FK is the authority; UI never offers a delete it knows fails |
| Answer removal on question delete | Database trigger `cascade_question_delete_to_answers` | — | Same statement, same transaction |
| Readiness (publish gate) | Frontend server (pure `readiness.ts`, re-checked on the re-read row) | Browser (same module renders the reason) | A DB trigger would refuse `bulk_import`/dev-seed rows published with only `en` names (the E2E base dataset is exactly that) |
| Filtering, grouping, effective status | Frontend server load (pure `listModel.ts`) | Browser | Whole project loaded at once (Q-03); pure function is unit-testable |
| Reorder interaction (keyboard, drag, announcements) | Browser | — | Client state until Save order |

## Standard Stack

### Core (all already in the repo; nothing installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| SvelteKit form actions + `$app/forms` (`enhance`, `deserialize`, `applyAction`) | repo's | Every write from the list and category pages | The pattern of `pending-tasks/+page.svelte` and the contestant page `[VERIFIED: codebase]` |
| `adminFormAction` / `requireAdminAction` (`lib/server/admin/requireAdminAction.ts`) | — | Gate before form read and writer build | Standing rule; makes order structural `[VERIFIED: codebase]` |
| `SupabaseAdminWriter` (`lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts`) via `createAdminWriter` | — | All reads/writes on the admin session | Standing rule; `scopedFrom` appends the project filter on reads/updates/deletes and supplies `project_id` on inserts `[VERIFIED: codebase]` |
| `fetchAllRows` (`@openvaa/app-shared`) | — | Paged reads of categories/questions | Hosted `max_rows` may be lower than local 50000 `[VERIFIED: codebase]` |
| Admin kit (`lib/admin/components/**`) | Phase 241 | `FormField`, `CheckboxGroup`, `LocalizedField`, `ErrorSummary`, `AdminDialog`, `ConfirmDialog`, `StatusBanner`, `EmptyState`, `AdminTable` | KIT-03 markup guard requires it `[VERIFIED: codebase]` |
| `createLiveAnnouncer` (`lib/components/input/liveAnnouncer.svelte.ts`), `RankingInput` pattern | — | Reorder announcements and the move-up/move-down baseline | The project's accessible reorder pattern (UI-SPEC T-10) `[VERIFIED: codebase]` |
| Vitest + jsdom + `expectNoAxeViolations` | repo's | Unit/component tests | Kit tests use it `[VERIFIED: codebase]` |
| pgTAP via `supabase test db` | repo's | `83-*.test.sql` | Estate standard `[VERIFIED: codebase]` |
| Playwright via `tests/scripts/e2e-run.sh`; `declareLightAndDarkScans` (`tests/tests/utils/themedAxeScans`) | repo's | `admin-questions` project and scans | `[VERIFIED: codebase]` |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| RPC for reorder | N table `.update()` calls from the action | Not one transaction; a mid-way failure leaves a half-applied order (violates MANAGE-03) |
| RPC for reorder | PostgREST `.upsert([{id, sort_order}])` | The insert arm needs `project_id`, `type`, `category_id` (NOT NULL) and the INSERT policy; `scopedFrom` upserts are ignore-duplicates only, so they can never change a row `[VERIFIED: codebase supabaseAdapter.ts]` |
| DB-enforced readiness (trigger on `draft=false`) | TS `readiness.ts` | A trigger would refuse `bulk_import`, dev-seed and E2E base rows that are published with `en` names only, and would collide with 247's import semantics |
| Reuse `OV007` for "the set of rows changed" | New `OV013` | `OV007` means "this row's version is stale"; the UI needs a distinct `reorder.stale` path with Reload. `OV013` is free (grep of schema and code: `OV001`–`OV012` used) |

**Installation:** none.

## Package Legitimacy Audit

Not applicable: this phase installs no external package (UI-SPEC *Registry Safety*; `240-AUDIT.md` verdict "none"). slopcheck not run because there is nothing to check.

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| — | — | — | — | — | — | No package added |

**Packages removed due to slopcheck [SLOP] verdict:** none. **Packages flagged as suspicious [SUS]:** none.

## Architecture Patterns

### System Architecture Diagram

```
Browser (R/questions)                          Frontend server (SvelteKit)                      Postgres (admin's JWT, RLS)
─────────────────────                          ───────────────────────────                      ──────────────────────────
GET /admin/questions?filters ───────────────▶ +page.server.ts load
                                                ├─ parent(): admitted?  (no → empty data)
                                                ├─ writer.readQuestionManagement() ──────────▶ question_categories, questions (draft arm)
                                                │                                              elections, constituencies, groups
                                                ├─ writer.questionAnswerCounts()  ───────────▶ admin_question_answer_counts(p)
                                                └─ listModel.build(rows, counts, query) ─▶ { sections, totals, countsFailed }
render sections / tables / status / readiness ◀─┘
                                                
Publish/Unpublish (row toggle) ──POST ?/setQuestionDraft──▶ adminFormAction
                                                ├─ re-read row (server's own version)
                                                ├─ publishing? readiness(row) fails → fail(422,{refused,reasons})
                                                └─ update {draft, updated_at: readVersion} ──▶ enforce_row_version (OV007)
                                                                                               RLS admin_update_questions
Publish category (ConfirmDialog) ──POST ?/setCategoryDraft──▶ same, readiness(category + its non-draft questions)
Delete question (ConfirmDialog, type-to-confirm) ──POST ?/deleteQuestion──▶ delete ──▶ AFTER DELETE strips answers (same tx)
Delete empty category ──POST ?/deleteCategory──▶ delete ──▶ FK 23503 if non-empty → "blocked" answer
Reorder mode (client state) ── Save order ──POST ?/reorder {order JSON}──▶ zod parse
                                                └─ writer.reorder(order) ─▶ admin_reorder_questions(p, order)
                                                                             ├─ user_can gate (42501)
                                                                             ├─ set equality vs stored (OV013)
                                                                             └─ UPDATE only moved rows (one tx)
after any success: invalidate list load → re-apply URL filters → focus rules (UI-SPEC)

R/questions/categories/new | [categoryId=uuid]
GET ─▶ load: category row (+version) + elections/constituencies + summed answer counts of its questions
POST ?/save ─▶ create: insert {draft:true, external_id: generated, sort_order: max+1} → redirect with banner
             edit:   update edited columns + updated_at: expectedVersion → OV007 → fail(409,{changed,current})
```

### Recommended Project Structure

```
apps/frontend/src/
├── lib/admin/questions/                  # phase-owned (not kit); 246/247 extend it
│   ├── components/
│   │   ├── QuestionCategorySection.svelte (+ .type.ts, .svelte.test.ts)
│   │   ├── QuestionStatus.svelte          (+ .type.ts, .svelte.test.ts)
│   │   ├── ReorderControls.svelte         (+ .type.ts, .svelte.test.ts)
│   │   ├── DeleteQuestionBody.svelte      (dialog body; + test)   # optional split
│   │   ├── CategoryForm.svelte            (+ .type.ts, .svelte.test.ts)
│   │   └── index.ts
│   ├── readiness.ts / readiness.test.ts   # pure
│   ├── listQuery.ts / listQuery.test.ts   # pure, over lib/admin/utils/urlList.ts
│   ├── listModel.ts / listModel.test.ts   # pure: grouping, filters, effective status, totals
│   ├── reorderModel.ts / .test.ts         # pure: move up/down/to index, order payload, "unchanged"
│   ├── reorderDrag.svelte.ts / .test.ts   # pointer drag over one zone (adaptation, Q-06)
│   └── externalId.ts / .test.ts           # generated, non-UUID category external id
├── lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts   # + question-management methods
├── lib/api/adapters/supabase/utils/refusalCodes.ts                # + questionSetChanged: 'OV013'
├── lib/routes/route.ts                                            # + 3 constants
├── lib/analytics/pageviewRoutes.ts                                # + 3 keys (unit test walks the route tree)
├── lib/dynamic-components/navigation/admin/AdminNav.svelte        # + 1 NavItem
└── routes/admin/(protected)/questions/
    ├── +page.server.ts, +page.svelte, page.server.test.ts, page.svelte.test.ts
    └── categories/
        ├── new/+page.server.ts, +page.svelte
        └── [categoryId=uuid]/+page.server.ts, +page.svelte, tests
apps/frontend/messages/<7 locales>/adminApp.questions.json
apps/frontend/project.inlang/settings.json                         # + pathPattern entry
apps/supabase/supabase/schema/505-question-rpcs.sql                # + admin_reorder_questions
apps/supabase/supabase/migrations/00036_admin_reorder_questions.sql (+ manifest line)
apps/supabase/supabase/tests/database/83-admin-reorder-questions.test.sql
tests/tests/specs/admin/admin-questions.spec.ts
tests/tests/fixtures/admin/adminQuestions.fixture.ts, tests/tests/utils/adminQuestionsData.ts
tests/playwright.config.ts                                         # + project, + PERM_CHAIN_ANCHOR entry
```

### Pattern 1: Draft-inclusive read for the admin (not `get_questions`)

**What:** read both tables through `scopedFrom` on the admin's session. The `authenticated_select_*` policies admit drafts through their `project.edit_questions` arm (`302-rls.sql` l. 965-990, 1047-1072). `get_questions` excludes drafts for **every** caller (`505-question-rpcs.sql`), so it cannot serve the admin list.
**Columns:** categories `id, external_id, name, short_name, info, category_type, election_ids, constituency_ids, entity_type, sort_order, draft, updated_at`; questions add `category_id, type, choices`. Order with `.order('sort_order', { nullsFirst: false }).order('id')` (the database's own `sort_order NULLS LAST, id`, also `bySortOrderThenId` in app-shared).
**Version:** keep `updated_at` exactly as PostgREST returned it, never through `Date` (243 rule; `enforce_row_version` compares microseconds).

### Pattern 2: Version-guarded table write mapped to outcomes

```typescript
// Source: pattern of SupabaseAdminWriter.updateEntity + startJobRecord (isRefusal on a table write)
async setCategoryFields(id: string, changes: CategoryChanges, expectedVersion: string): Promise<AdminEntityUpdateOutcome> {
  const { data, error } = await this.scopedFrom('question_categories')
    .update({ ...mapCategoryChanges(changes), updated_at: expectedVersion }) // naming updated_at arms enforce_row_version
    .eq('id', id)
    .select('updated_at')
    .maybeSingle();
  if (error) {
    if (isRefusal(error, 'entityChanged')) return { type: 'changed' };   // OV007
    reportRpcFailure('question_categories.update', error.code);
    return isRefusal(error, 'forbidden') ? { type: 'forbidden' } : { type: 'failure' };
  }
  if (!data) return { type: 'failure' };  // RLS hid it or it was deleted: the page answers not-found on reload
  return { type: 'saved', version: data.updated_at };
}
```

### Pattern 3: Publish/unpublish with the server's own read

Do not send the list page's version for a toggle (a reorder or another toggle bumps `updated_at` and would turn every publish into a false conflict). The action re-reads the row, checks readiness on what is stored now, and writes `{ draft, updated_at: <the version it just read> }`. A write between that read and the write is still refused `OV007` and reported as `errors.writeFailed` (or re-tried once). Category publish re-reads the category **and** its questions and checks readiness of the category and every non-draft question in it (UI-SPEC *Status and readiness*).

### Pattern 4: The reorder RPC (migration `00036`)

```sql
-- Source: shape of merge_question_custom_data_locale (504) + admin_question_answer_counts (505); new
CREATE OR REPLACE FUNCTION public.admin_reorder_questions (p_project_id uuid, p_order jsonb) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_categories uuid[];
  v_questions  uuid[];
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'admin_reorder_questions: not allowed' USING ERRCODE = '42501';
  END IF;
  IF p_order IS NULL OR jsonb_typeof(p_order) <> 'array' THEN
    RAISE EXCEPTION 'admin_reorder_questions: the order must be a JSON array' USING ERRCODE = '22023';
  END IF;
  -- shape: [{ "category_id": uuid, "question_ids": [uuid, …] }, …]; any other shape → 22023
  -- set equality, duplicates included:
  --   categories named = categories of p_project_id, each once
  --   for each category, question_ids = questions with that category_id, each once
  -- otherwise RAISE … USING ERRCODE = 'OV013' ('the questions or categories have changed since they were read')
  -- then, in this one statement each:
  --   UPDATE question_categories SET sort_order = <0-based position>  WHERE id = … AND sort_order IS DISTINCT FROM …
  --   UPDATE questions SET sort_order = <0-based running position across the whole project, in category order>
  --                    WHERE id = … AND sort_order IS DISTINCT FROM …
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_reorder_questions (uuid, jsonb) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.admin_reorder_questions (uuid, jsonb) TO authenticated;
```

Decisions behind the sketch (each recommended):
- **INVOKER + explicit gate:** RLS `admin_update_*` (`project.edit_questions`) still governs every row; the explicit `user_can` first makes a non-editor's call a `42501` rather than a silent zero-row update (an RLS-hidden UPDATE affects nothing and raises nothing). Same gate shape as `admin_question_answer_counts`.
- **Global running question positions:** `DataRoot.questions` (no filter) sorts questions globally by `order` (`dataRoot.ts` l. 210-227); category-scoped lists flatten categories then questions (`findQuestions`, `getQuestionsByType`). Numbering questions per category (0..n each) would interleave them in the global list. Numbering across the project in category order keeps both views consistent `[VERIFIED: codebase]`.
- **Write only moved rows:** every written row's `updated_at` moves (`set_updated_at`). An open category page (or 246's editor) would then get a false `OV007`. `IS DISTINCT FROM` keeps the bump to the rows whose position changed.
- **Not naming `updated_at`:** the version guard is not armed; staleness of the *set* is `OV013`; staleness of a row's *content* does not matter to an order.
- **Triggers that still fire on a `sort_order` update** (measured that a plain `sort_order` update succeeds as admin): `validate_question_choices_before_insert_or_update` (BEFORE UPDATE on all columns; for `preferenceOrder` it re-checks choice-id uniqueness and bounds on every write) and `validate_question_type_change_trigger` (early return when type/choices/bounds are unchanged). A legacy-invalid `preferenceOrder` row would refuse the whole reorder with `P0001`; map any non-`OV013`/`42501` error to `reorder.failed`.
- **Concurrency:** under READ COMMITTED a question inserted and committed after the set check is not renumbered; it keeps its own `sort_order` (NULL → last). Acceptable; no table lock.

### Pattern 5: Answer counts (243's RPC, first frontend consumer)

```typescript
// Source: 505-question-rpcs.sql admin_question_answer_counts; writer shape of listPendingTasks
async questionAnswerCounts(): Promise<{ type: 'success'; counts: Map<string, { candidates: number; organizations: number }> } | { type: 'failure' }> {
  const { data, error } = await this.supabase.rpc('admin_question_answer_counts', { p_project_id: this.projectId });
  if (error || data === null) { reportRpcFailure('admin_question_answer_counts', error?.code); return { type: 'failure' }; }
  // validate with a zod schema in app-shared; a question with no row → "—" (answers.unavailable)
}
```

Semantics to show (243 A4/A5): "answered" = the question's key is present in the entity's `answers` (an empty-array entry counts), and "party" = a row of `public.organizations`. These are exactly the entries a delete removes, so the delete dialog's sentence is literally true. The category page's type-change confirmation sums the counts of the category's questions. The RPC returns **no rows, not an error**, to a caller without the permission. Every admitted admin role holds `project.edit_questions` (matrix `301-auth-functions.sql`), so treat "no row for a question" as unavailable rather than zero.

### Pattern 6: Reorder mode in the browser

- Client state: `arrangement = { categories: Array<{ id, questionIds }> }` from the loaded data; `unchanged` = deep-equal to stored; `reorderModel.ts` pure moves.
- Render by position: `AdminTable` keys rows by `rowId` (`{#each rows as row (rowId(row))}`, `AdminTable.svelte` l. 204). Kit components are out of scope, so in reorder mode pass rows as `{ position, question }` with `rowId = (row) => String(row.position)`. Then a move re-renders content in the same `<tr>` and the pressed button keeps focus (RankingInput's rule). Category sections use `{#each sections as section, index (index)}`.
- `reorderDrag.svelte.ts` is an adaptation of `createPointerSortable`'s behaviour over a flat id list per zone (one zone for categories, one per category for questions). `sortable.svelte.ts` is tied to `MultiSelection` and ships in the voter bundle (Q-06).
- Save: POST `?/reorder` with one JSON field; the action parses it with zod (array of `{ category_id: uuid, question_ids: uuid[] }`, bounded length) and calls the RPC; `OV013` → `{ type: 'stale' }` (409); other → 500/`failed`. On failure the arrangement stays on screen (Q-14).
- Leave guard: `beforeNavigate` + kit `ConfirmDialog` (UI-SPEC R6), plus `beforeunload` while unsaved. The shared `PreventNavigation` uses a native question, so it does not meet the contract.

### Pattern 7: Category create

- Insert through `scopedFrom('question_categories').insert({...})` (project supplied), `draft: true`, `sort_order: (max stored sort_order ?? -1) + 1` read just before (a race only ties; ties order by id), `external_id` generated (Pitfall 4), `category_type` from the radio, scope arrays (`[]` or `null` = all; store `null` when nothing is checked, matching the "null or empty means all" rule).
- Redirect to `AdminAppQuestions` with the success banner. The banner text must survive the redirect: use a search param the list load reads once, e.g. `?created=<id>`, and resolve the name from the loaded data. Do not use a flash cookie (new infrastructure).
- Edit: write only the edited columns; localized fields through `mergeLocalizedField` (`lib/admin/contestants/localizedField.ts`), so stored locales outside the form survive. Keep `color`, `image`, `subtype`, `election_rounds`, `custom_data`, `draft`, `sort_order` untouched (UI-SPEC).

### Anti-Patterns to Avoid
- **`get_questions` for the admin list:** it hides drafts from everyone.
- **Service role in any action:** violates the standing rule; RLS/trigger answers would be bypassed.
- **Passing `updated_at` through `new Date()`:** turns every save into a false `OV007`.
- **Numbering question `sort_order` per category:** breaks `DataRoot.questions` global order.
- **Rewriting every row on reorder:** mass `updated_at` bump → false conflicts for everyone; and in E2E it rewrites base rows.
- **Keyed `AdminTable` rows in reorder mode:** focus is lost or jumps on a move.
- **A DB trigger for readiness:** refuses legitimate imports and the E2E base dataset.
- **Two `{#if}` branches for a publish toggle:** loses focus (UI-SPEC: one element whose text/icon flip).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Stale-edit detection | compare timestamps in TS | `enforce_row_version` (`OV007`) by naming `updated_at` in the SET | Microsecond precision, measured under concurrency in 243 |
| Answer removal on delete | an action that edits candidates' answers | `cascade_question_delete_to_answers` | Same statement; measured: an admin-session delete leaves `answers = {}` |
| "Category not empty" check race | count-then-delete in TS | FK `23503` → map to D3b sentence | FK is atomic |
| Answer counts | TS loop over entities | `admin_question_answer_counts` | Gated, INVOKER, one query |
| Admin gate | per-action session checks | `adminFormAction` | Order (gate before form/writer) is structural |
| Paged reads | manual `.range` loops | `fetchAllRows` | Hosted `max_rows` |
| Localized merge | spread in the action | `mergeLocalizedField` | Keeps stored locales outside the form; empty removes |
| Dialogs, banners, focus return | new dialog markup | `ConfirmDialog`/`AdminDialog`/`StatusBanner` | Markup guard forbids `<dialog>` outside the kit |
| Plural messages | string concatenation | inlang `declarations`/`selectors`/`match` with `=0`, `=1`, `*` | `messages/README.md` § 6, variant check |
| URL list query | new parser | `lib/admin/utils/urlList.ts` + `contestants/listQuery.ts` shape | Existing bounds and tests |

**Key insight:** the database already holds every refusal this phase needs except one (set-staleness of an order). The phase is mostly mapping SQLSTATEs to the UI-SPEC's sentences.

## Common Pitfalls

### Pitfall 1: E2E makes an owned question visible to voters
**What goes wrong:** `voter-journey` asserts exactly 5 category checkboxes (`voter-journey.spec.ts` l. 878) and runs concurrently in the same project, in the same scheduling phase as the admin leaves (`PERM_CHAIN_ANCHOR`). A published owned category holding a published question breaks it intermittently.
**Why:** every admin E2E project writes in the one project the dev server serves.
**How to avoid:** do every question-level publish/unpublish/delete inside an **owned draft category**: a published question there stays hidden (`publish.questionDoneHidden`). Assert the "makes N questions visible" dialog text on an owned draft category holding N published questions, then **Cancel**. Perform the real category publish/unpublish on an owned category whose questions are all drafts. The voter rollup drops a category with no applicable questions (`questionRollup.ts` l. 89-91: `getApplicableQuestions(targets).length > 0`, the same mechanism the spec's comment cites for `QG-Opin-Filt-B`). Answers cannot be seeded on a draft question (`OV011`, for every writer including service role), so assert the delete dialog's n>0 counts on a **base** question and Cancel; perform the real delete on an owned, unanswered draft question (the `=0` branch).
**Warning signs:** red `voter-journey` category count in the targeted or full run.

### Pitfall 2: Reorder save rewrites base rows
**What goes wrong:** base categories and questions have `sort_order = NULL` (the e2e template sets none; generators set `i` only for synthetic rows) and order by random UUID. The first save numbers every row. Base relative order is preserved, so voters see no change, but base rows are mutated, their `updated_at` bumps, and perm datasets seeded later (generators number from 0) would then interleave with base rows differently than before.
**How to avoid:** the spec's `beforeAll` records base rows' `sort_order` (service role); `afterAll` restores them and asserts they equal the recorded values. Owned rows are created with large `sort_order` values (for example 10000+) so they sit last. Tests move only owned rows. Record this as the one place the spec writes on base rows, mirroring admin-contestants' "put the reserved rows back".
**Warning signs:** perm projects later in the run show changed question order.

### Pitfall 3: Stale-set flake in the reorder E2E
**What goes wrong:** another project inserts or deletes a question between page load and Save → `OV013`.
**Why it is safe here:** during the anchor phase no other project writes questions in the E2E project (`data-setup-contestant-journey` and `data-setup-entity-selection` do not seed; `storage-cleanup` writes in its own scratch project; perm setups wait for the anchor). Keep `admin-questions` a leaf on `data-setup-base` **and** in `PERM_CHAIN_ANCHOR`, like `admin-contestants`. Its pages read the settings row every perm setup REPLACEs.
**Use it deliberately:** the stale path test inserts an owned draft question with the service role after the page loads, then saves → `reorder.stale` + Reload questions.

### Pitfall 4: A generated external id shaped like a UUID
**What goes wrong:** the interchange format refuses a UUID-shaped **reference** (`ReferenceSchema`, `uuid_reference`, `questionInterchange.schema.ts` l. 86-90). A category whose external id is a UUID makes every question referencing it unexportable/unimportable in 247. A `NULL` external id is `missing_external_id` on export (`fromStoredRows.ts` l. 136).
**How to avoid:** generate `category-` + 10 lowercase base-36 characters from `crypto.getRandomValues` (`externalId.ts`, unit-tested: never matches the UUID pattern). On the rare `23505` (unique per project), regenerate once.

### Pitfall 5: UI-created rows escape the prefix teardown
**What goes wrong:** categories created through the UI get server-generated external ids, not `test-…`, so no prefix teardown removes them after a crashed run. They then appear in later runs' lists and reorders.
**How to avoid:** every UI-created category name carries a spec marker (e.g. `[admin-questions]`). `beforeAll` and `afterAll` delete owned rows by prefix (hooks-created, `test-e2e-admin-questions-`) **and** UI-created rows by the name marker (service role), and assert none is left. Delete questions before categories (FK).

### Pitfall 6: Focus loss on move
`AdminTable` keys rows by `rowId`. Moving a keyed row moves the DOM node, and focus on the pressed button is lost or follows the node. Key by position in reorder mode (Pattern 6). Section `{#each}` by index likewise.

### Pitfall 7: Readiness with plain-string choice labels
`LocalizedChoice.label` may be stored as a plain string (`ChoiceSchema` accepts `string`). Treat a non-empty plain string as present in every locale [ASSUMED]; otherwise every legacy choice question reads "not ready".

### Pitfall 8: Base questions are `en`-only
The E2E base dataset's names are `{ en: … }` only, while "every project locale" = the seven `staticSettings.supportedLocales`. Published base rows show no readiness line (readiness is shown for drafts only), so nothing changes there. But any E2E fixture that must publish needs names (and choice labels) in all seven locales.

### Pitfall 9: Concurrent shared-file edits
The review session's fixes touch `supabaseAdminWriter.ts` (the `jobStore.type.ts` import), `route.ts` (factor-analysis route), `project.inlang/settings.json` (a `factorAnalysis` namespace sweep is possible) and the generated `translationKey.ts`. Plan 1 starts with `git pull` and re-reads these four files. Additions go in their own regions (new methods at the end of the class; new route constants after `AdminAppPendingTasks`; a new `pathPattern` line).

### Pitfall 10: Front page drifts under v2.20
`R/+page.svelte` is v2.20's (FRONT-04, Phase 223 not yet planned at `e225ece86`). The last plan re-fetches `origin/feat/voter-production-readiness`, diffs the file, records the commit read, and adds exactly one entry in whatever form that file has then (UI-SPEC N2). Keep the hard-coded "Jobs Monitoring" text: E2E fixtures find the admin home by it.

### Pitfall 11: `max_rows` and the counts RPC
Hosted PostgREST `max_rows` can cap both the table reads and the set-returning RPC. Use `fetchAllRows` for the tables. Questions per project are tens to hundreds, well under any cap for the RPC.

### Pitfall 12: Readiness check vs publish race (accepted)
Category publish checks the readiness of its non-draft questions and then writes only the category row. A question edited between the check and the write is not re-checked. Accepted [ASSUMED]; document in the action's TSDoc.

## Code Examples

### Mapping refusals in an action (shape of the contestant page)

```typescript
// Source: routes/admin/(protected)/contestants/[entityType]/[entityId]/+page.server.ts
export const actions = {
  setQuestionDraft: adminFormAction(async (_event, form, writer) => {
    const id = uuidOf(form.get('id'));
    const draft = booleanOf(form.get('draft'));
    if (!id || draft === null) return badInput();
    const stored = await writer.getQuestionForPublish(id);            // re-read: row + its category's draft
    if (stored.type === 'not-found') return fail(404, { type: 'refused' as const, reason: 'not-found' as const });
    if (stored.type !== 'success') return internalError(LOG_PREFIX, 'setQuestionDraft.read');
    if (!draft) {
      const reasons = questionReadiness(stored.question, LOCALES);     // lib/admin/questions/readiness.ts
      if (reasons.length) return fail(422, { type: 'notReady' as const, reasons });
    }
    const outcome = await writer.setQuestionDraft(id, draft, stored.question.version);
    if (outcome.type === 'saved') return { type: 'done' as const, notice: draft ? 'unpublished' : 'published' };
    if (outcome.type === 'changed') return fail(409, { type: 'changed' as const });
    return outcome.type === 'forbidden' ? forbidden() : internalError(LOG_PREFIX, 'setQuestionDraft');
  })
};
```

Return reason **codes**, not English (the page renders `readiness.*` with `Intl.ListFormat` in the UI locale). No message names a candidate or party.

### Category delete

```typescript
// FK refusal → the D3b sentence; measured 23503 for an admin session
const { error, data } = await this.scopedFrom('question_categories').delete().eq('id', id).select('id');
if (error?.code === '23503') return { type: 'notEmpty' };
```

Add `notEmpty: '23503'` (foreign_key_violation) to `REFUSAL_CODES` with its line in the TSDoc list, and `questionSetChanged: 'OV013'`.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Category type `default` | `info` / `opinion` only | akita `00030`, restack | Two filter/radio values; no "default" label |
| Raw `btn`/`select` in admin pages | Admin kit + markup guard | Phase 241 | Every control from the kit |
| Filter Apply as `main` | Apply `prominent`; one `main` per page | restack | Add category is the list's `main` |

**Deprecated/outdated:** `AdminPager` (removed by 241; remnants under review). `lib/components/controller` (moving to `jobs/` in CMP-1).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | PostgREST returns a trigger's custom SQLSTATE (`OV007`) in `error.code` for a table `.update()`, as it does for `23505` on a table insert (`startJobRecord`) and for trigger codes raised inside RPCs | Pattern 2 | Category save conflict would surface as generic failure; covered by a writer unit test (mocked) and the E2E conflict test, so it fails loudly. Docs host unreachable from this session (docs.postgrest.org must be allowed in the network settings to cite it) |
| A2 | `OV013` is free on every branch that will merge (`akita-ship-wip`, `feat/voter-production-readiness`) | Pattern 4 | Renumber at merge; re-check before the phase closes (the standing rule) |
| A3 | Migration `00036` and pgTAP `83` are the next free numbers at execution | Pattern 4 | Local refs read: akita tip `00032`, v2.20 `00026`; re-fetch before writing the migration |
| A4 | A plain-string choice label counts as present in every locale for readiness | Pitfall 7 | Legacy choice questions read "not ready"; adjust one rule |
| A5 | Readiness is enforced only in TypeScript (no DB trigger) | Responsibility map | A direct REST write could publish an unready row; acceptable, as the API is admin-only and D7 keeps validation in the app for imports too |
| A6 | Question `sort_order` is numbered across the project in category order, 0-based | Pattern 4 | If 246/247 assume per-category numbering, their writes could interleave; state it in the database skill |
| A7 | The publish toggle writes with the server's own read version, not the page's | Pattern 3 | The alternative (page's version) gives false conflicts after any reorder |
| A8 | The create banner survives the redirect through a `?created=<id>` search param read by the list load | Pattern 7 | Any equivalent works; a flash-cookie would be new infrastructure |
| A9 | A published owned category with zero applicable questions is invisible in every voter list a concurrent spec asserts | Pitfall 1 | Read from `questionRollup.ts` and the voter-journey comment; the targeted voter-journey run is the check |
| A10 | Delete does not re-check answer counts at the moment of delete (the dialog's counts come from the load) | MANAGE-05 | A candidate answering in between makes the sentence one off; acceptable [ASSUMED] |
| A11 | `bulk_import` (service role, E2E hooks) accepts `draft` on both tables | E2E design | 242 updated dev-seed `permittedKeys` for `draft`; if not, hooks use `insert` directly |

## Open Questions (RESOLVED)

1. **Does `assert-a11y-scan-wiring.mjs` pin the scan count (14)?** Its messages say "the 14 scans". The planner must read the script's checks before adding `admin-questions-list` and update the count wherever it is asserted, plus the spec's header ("seven pages, fourteen tests") and the `admin-a11y-scan` comment in `playwright.config.ts`.
   **RESOLVED:** the script names the count only in prose (its docblock, l. 14, and one violation message, l. 257); no check compares a number. Adding `admin-questions-list` makes 16 scans (eight pages, light and dark): 245-06 updates the prose "14 scans" → "16 scans" with no logic change, the spec header to "eight pages … Sixteen tests" and the `playwright.config.ts` comment to eight pages.
2. **Where does 246 put its editor link?** Q-08: the 245 name cell is plain text. 246 turns it into a link. 245 should make the cell a snippet that 246 can wrap, with no placeholder link.
   **RESOLVED:** `QuestionCategorySection` takes a `nameCell` snippet (245-07); the list page passes plain text in 245, and 246 passes its editor link through the same snippet. No placeholder link is rendered.
3. **Analytics params for the category route:** recommend `NO_PARAMS` for all three new routes in `pageviewRoutes.ts` (a category id is not personal, but no analysis needs it). The planner may choose `{ categoryId: isId }`.
   **RESOLVED:** `NO_PARAMS` for all three: `AdminAppQuestions` in 245-06, `AdminAppQuestionCategoryNew` and `AdminAppQuestionCategory` in 245-10. Each constant lands with its first page file (routeConsistency C2 refuses a ROUTE constant without one).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, tests | ✓ | v24.21.0 | — |
| Yarn | workspaces | ✓ | 4.18.1 | — |
| Docker + local Supabase (`supabase_db_openvaa-local`) | pgTAP, `db:types`, `db:lint:sql`, schema equivalence, E2E | ✓ (running) | applied migrations up to `00035` | `openvaa-stack-up` if stopped |
| Stack lock `/tmp/claude-0/openvaa-stack.lock` | serialising E2E/db resets with other sessions | ✓ (exists) | — | — |
| Playwright browsers | E2E | assumed ✓ (restack-full ran) | — | `yarn playwright install` |

Phase scripts: copy `241-…/scripts/e2e-hold.sh` (hard-codes `WT=/home/user/wt-241`) and `243-…/scripts/applied-gate.sh` into `245-…/scripts/`, adjusted to this checkout (`/home/user/voting-advice-application`) or a 245 worktree.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (jsdom, `expectNoAxeViolations`); pgTAP (`supabase test db`); Playwright via `tests/scripts/e2e-run.sh` |
| Config file | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/frontend vitest run src/lib/admin/questions src/routes/admin/\(protected\)/questions src/lib/api/adapters/supabase/adminWriter src/lib/analytics/pageviewRoutes.test.ts` |
| pgTAP subset | `yarn workspace @openvaa/supabase test:db` (full, ~4039 tests); subset runs lack `tests/fixtures` (07's witness cell reads red in a subset; known) |
| Full suite command | `yarn test:unit && yarn lint:check && yarn workspace @openvaa/frontend check && yarn typecheck`; DB: `yarn db:reset && yarn workspace @openvaa/supabase test:db && yarn db:lint:sql && yarn check:schema-equivalence`; E2E full: `flock -o /tmp/claude-0/openvaa-stack.lock tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/245-full --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| MANAGE-01 | Grouping, filter semantics (own scope ∧ category scope, empty = all), effective status (3 states), Status filter Visible/Hidden/Draft overlap, totals, empty-category rule | unit | quick run `listModel.test.ts`, `listQuery.test.ts` | ❌ W0 |
| MANAGE-01 | Load: draft-inclusive reads, counts joined, counts failure → `countsFailed` + "—", load failure, not admitted → no calls | unit | `questions/page.server.test.ts` | ❌ W0 |
| MANAGE-01 | Writer: `readQuestionManagement`, `questionAnswerCounts` (zod, failure arms) | unit | `supabaseAdminWriter.test.ts` | ✅ extend |
| MANAGE-01 | `QuestionCategorySection`, `QuestionStatus` render + axe | component | quick run | ❌ W0 |
| MANAGE-01 | Page shows sections, five filters (election/constituency render on base data), counts equal service-role-computed counts for a base question | E2E | `e2e-run.sh … --project admin-questions` | ❌ W0 |
| MANAGE-02 | Create: draft, appended, generated non-UUID external id; edit: merge locales, `OV007` → changed + Reload/Save again; type change on answered category → confirm | unit | `categories/**/page.server.test.ts`, `externalId.test.ts`, `CategoryForm.svelte.test.ts` | ❌ W0 |
| MANAGE-02 | Create, edit (all 7 locales × name/short/info), delete empty category; conflict banner after a service-role bump | E2E | `--project admin-questions` | ❌ W0 |
| MANAGE-03 | RPC: role matrix (project admin ok; candidate, party editor, other project's admin → 42501; anon no EXECUTE), malformed → 22023, stale (missing/extra/duplicate/wrong-category/other-project id) → OV013, success positions, only moved rows bump `updated_at`, refusal leaves every `sort_order` unchanged, `get_questions` order follows | pgTAP | `83-admin-reorder-questions.test.sql` (red first via `to_regprocedure` guard) | ❌ W0 |
| MANAGE-03 | `reorderModel` moves/edges/unchanged/payload; `reorderDrag` cancel paths; `ReorderControls` first/middle/last + axe; action: zod refusal 400, `OV013` → stale 409, other → failed | unit | quick run | ❌ W0 |
| MANAGE-03 | Keyboard-only reorder of owned categories and owned questions; drag reorder; reload → order stands; forced failure (`page.route` → 500) → banner, reload → old order whole; stale (service-role insert after load) → Reload questions | E2E | `--project admin-questions` | ❌ W0 |
| MANAGE-04 | `readiness.ts`: names per locale, choices ≥ 2 with labels per locale, other localized fields all-or-none, category includes non-draft questions | unit | `readiness.test.ts` | ❌ W0 |
| MANAGE-04 | Actions re-check readiness on the re-read row; refused → 422 reasons; publish in draft category → `doneHidden` | unit | `questions/page.server.test.ts` | ❌ W0 |
| MANAGE-04 | Publish disabled with reason (owned `en`-only draft); publish ready draft in draft category; category dialog states N (Cancel); real publish/unpublish of an all-draft owned category | E2E | `--project admin-questions` | ❌ W0 |
| MANAGE-05 | Admin-session question delete strips answer keys from candidates and organizations; non-empty category delete → 23503 for admin | pgTAP | `83-…` (cells on existing behaviour, measured passing today; their negative control is dropping the cascade trigger in a hold) | ❌ W0 |
| MANAGE-05 | Delete body: counts 0 / n / unknown (confirm disabled with reason), draft vs published (Unpublish instead) + axe | component | quick run | ❌ W0 |
| MANAGE-05 | Base question dialog names counts (Cancel); owned draft question delete with type-to-confirm; Unpublish instead on an owned published question; non-empty category → explanatory dialog | E2E | `--project admin-questions` | ❌ W0 |
| MANAGE-06 | Route constants + `pageviewRoutes` (the route-tree walk test) | unit | `pageviewRoutes.test.ts`, `routeConsistency.test.ts` | ✅ (fail until registered) |
| MANAGE-06 | Menu item in en and fi leads to the list (`createNavMenu` like 240's `menu:` test); front-page link named "Questions" | E2E | `--project admin-questions` | ❌ W0 |
| all | 7-locale parity of `adminApp.questions.json`, variant check, catalog namespaces | unit/static | `src/lib/i18n/tests/translations.test.ts`; `yarn assert:i18n-catalog-namespaces` | ✅ extend |
| all | Markup guard over the new files | static | `yarn assert:admin-kit-markup` (in `lint:check`) | ✅ |
| all | Light/dark axe of the list page | E2E | `--project admin-a11y-scan` (+2 → 16) | ✅ extend |

### Sampling Rate
- **Per task commit:** the quick vitest command; pgTAP `83` + `00-helpers` in a hold for DB tasks.
- **Per plan:** `yarn lint:check`, `frontend check`, `yarn test:unit`; targeted E2E per touched project (`admin-questions`, `admin-a11y-scan`, `admin-contestants` for the menu, `voter-journey` once after the first E2E data writes to prove Pitfall 1 holds); each new test red first.
- **Phase gate:** full run `245-full`, expected total = 1044 + `admin-questions` N + 2 (`admin-a11y-scan`), every other project equal to `restack-full` title for title (write `E2E-EXPECTED`-style expectation before the run, as the restack did).

### Wave 0 Gaps
- [ ] `apps/supabase/supabase/tests/database/83-admin-reorder-questions.test.sql`: red before `00036`
- [ ] `lib/admin/questions/{readiness,listQuery,listModel,reorderModel,externalId}.test.ts`
- [ ] Component tests for the four components and `CategoryForm`
- [ ] `routes/admin/(protected)/questions/page.server.test.ts` and `categories/**/page.server.test.ts` (shape of `contestants/[…]/page.server.test.ts`)
- [ ] `tests/tests/specs/admin/admin-questions.spec.ts`, fixture, data module; `playwright.config.ts` project (leaf, `data-setup-base`, empty storage state, `fullyParallel: false`, explicit `testMatch`, in `PERM_CHAIN_ANCHOR`)
- [ ] `245-…/scripts/e2e-hold.sh`, `applied-gate.sh` (copied, paths adjusted)

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes (inherited) | Admin session; protected layout admission |
| V3 Session Management | yes (inherited) | Cookie session via `locals.supabase`; no session data in load output |
| V4 Access Control | yes | `adminFormAction` (401/403) + RLS `project.edit_questions` + `user_can` gate in the RPC; project from the adapter, never from the form |
| V5 Input Validation | yes | zod for the reorder payload (bounded array/uuid); explicit parsers for ids/booleans/localized fields (`uuidOf`, `booleanOf`, `MAX_NAME_LENGTH`); category type from the enum only |
| V6 Cryptography | no (external id randomness only) | `crypto.getRandomValues`, not `Math.random` |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cross-project write via a forged id | Tampering / EoP | `scopedFrom` project filter + RLS; RPC set check limits to `p_project_id`'s rows; the category-tenancy trigger (23514) |
| Non-editor calling the reorder RPC through REST | EoP | Explicit `user_can` gate → 42501 (pgTAP role matrix) |
| Oversized reorder payload (DoS) | DoS | zod `max` on array lengths; RPC refuses shape |
| Stale overwrite of another admin's edit | Tampering | `OV007` version guard |
| Information disclosure in refusals | Info disclosure | Codes, not raw messages; no candidate named (EDIT-05 rule applies already) |
| CSRF on form actions | Tampering | SvelteKit's built-in origin check for form actions (unchanged) |

## Sources

### Primary (HIGH confidence)
- Codebase: `apps/supabase/supabase/schema/{103-questions,105-answers,302-rls,303-column-grants,301-auth-functions,500-external-id,504-admin-rpcs,505-question-rpcs}.sql`; `migrations/` (00001–00035) and manifest; `tests/database/` (up to 82).
- Local database measurement (rolled back, 2026-12-13, at `00035`): as a project admin, `admin_question_answer_counts` → `(q, 1, 0)`; `DELETE question_categories` with a question → FK `questions_category_id_fkey` violation; `UPDATE questions SET updated_at = <stale>` → `questions: the row has changed since it was read` (`enforce_row_version`); `UPDATE … SET sort_order` → 1 row; `DELETE questions` → 1 row and the candidate's `answers` became `{}`.
- Frontend: `supabaseAdminWriter.ts`, `adminWriter.ts`, `requireAdminAction.ts`, `actionFailures.ts`, `formFields.ts`, `refusalCodes.ts`, `supabaseAdapter.ts` (`scopedFrom`), the contestant and pending-tasks routes, `AdminTable.svelte`, kit type files, `questionRollup.ts`, `dataRoot.ts`, `election.ts`, `route.ts`, `pageviewRoutes.ts`, `AdminNav.svelte`, `R/+page.svelte`, `liveAnnouncer.svelte.ts`, `sortable.svelte.ts`, `PreventNavigation.svelte`.
- app-shared interchange: `questionInterchange.schema.ts`, `fromStoredRows.ts`.
- E2E: `tests/playwright.config.ts` (anchor, admin projects, setups), `admin-a11y-scan.spec.ts`, `admin-contestants.spec.ts` (`menu:`), `adminContestants.fixture.ts`, `voter-journey.spec.ts` l. 870-880, `storage-cleanup.spec.ts`, `packages/dev-seed/src/templates/e2e/base.ts`, generators.
- Planning: `REQUIREMENTS.md`, `ROADMAP.md`, `STATE.md`, `245-UI-SPEC.md`, `243-01-SUMMARY.md`, `242-01-SUMMARY.md`, `restack/RESTACK.md`, `restack-full.summary.json` (admin-a11y-scan 14, admin-contestants 47, total 1044), todo `2026-12-13-restack-on-akita-ship-wip.md` (the 8 deferred fixes).

### Secondary (MEDIUM confidence)
- PostgREST passes SQLSTATE in `error.code` for table writes: inferred from in-repo use (`23505` on a table insert in `startJobRecord`; trigger codes inside RPCs). Official docs not reachable from this session.

### Tertiary (LOW confidence)
- None used for a recommendation.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH (nothing new; every piece read in the tree)
- Data access and database behaviour: HIGH (read + measured)
- Reorder RPC design: HIGH for necessity, MEDIUM for the exact shape (planner's to finalise; pgTAP pins it)
- E2E isolation: MEDIUM (reasoned from config and specs; the targeted `voter-journey` run is the proof)
- Pitfalls: HIGH for 1, 2, 4, 6 (evidence in the tree); MEDIUM for 9-10 (depend on other sessions' timing)

**Research date:** 2026-12-13
**Valid until:** the next rebase/merge onto `akita-ship-wip` or `feat/voter-production-readiness`, or the review session's 8 fixes landing; re-check migration/pgTAP/OV numbers and the four shared files then.
