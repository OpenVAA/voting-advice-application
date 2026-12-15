# Phase 246: Question Editor - Research

**Researched:** 2026-12-14
**Domain:** SvelteKit admin form over raw Supabase rows (version-guarded writes, trigger refusals), fractional order keys in Postgres and TypeScript
**Confidence:** HIGH for the codebase facts (read on the tree at `284ec7d94`); MEDIUM for the design recommendations, which are reasoned rather than measured

## Summary

The editor sits on infrastructure that 243 and 245 already proved. The version guard (`enforce_row_version`, OV007) works through PostgREST `.update({ ..., updated_at: expectedVersion })`. The answer guard (`validate_question_type_change`, OV012) and the choice rules (`validate_question_choices`, bare `RAISE`, so P0001) fire on every writer. `admin_question_answer_counts` gives the counts. `CategoryForm.svelte` plus its `+page.server.ts` is a working template for a version-guarded form with a server-side merge, a 409 that carries the current row, "Save again", "Reload", `ErrorSummary` and a confirm dialog. The 245 list page has the `beforeNavigate` + `ConfirmDialog` + `beforeunload` leave guard. Nothing in the editor needs a new library, a kit change or a database object. The one migration this phase may append (ROADMAP standing rule: at most one per phase) goes to the ordering directive.

The question write needs **no RPC**. The save action re-reads the row, refuses with 409 when `updated_at` differs from the form's version, and otherwise builds the whole `custom_data` (stored keys, plus the keys the form sets, minus the keys it clears). It then writes with `updated_at: expectedVersion`. Any job write in between bumps `updated_at` (job writers do not name it, so `set_updated_at` runs), so the guarded UPDATE refuses with OV007. That makes the read, merge and write atomic without `merge_question_custom_data`. The ordering directive (D-01 … D-13) needs one migration: `sort_order` on both tables becomes `double precision`, `admin_reorder_questions` is replaced by a version that takes the full arrangement **and** the moved keys, and `get_questions` orders questions by category position first. The planner must know two things the UI-SPEC does not say. (1) `@openvaa/data` throws `DataProvisionError` for a number question with `min === max` and for an ordinal question whose choice values are all equal. The UI-SPEC's validation ("lowest ≤ highest", "warn, do not refuse" duplicates) would let an admin save a published question that breaks question loading for voters. (2) Answers to a draft question, or to a question in a draft category, are refused for every writer (OV011). So the E2E project cannot make an *owned* answered question without briefly publishing it, which the parallel `voter-journey` project could observe.

**Primary recommendation:** Copy the `CategoryForm` and `categories/[categoryId=uuid]/+page.server.ts` structure into the question editor, with pure `questionForm.ts` and `semanticDiff.ts` shared by browser and server. Write through two new `SupabaseAdminWriter` methods (`createQuestion` and `saveQuestion`, never `updateQuestion`), each one guarded PostgREST statement. Put the order-key utility in `packages/app-shared/src/utils/orderKeys.ts` and land the ordering work (migration 00037, RPC replacement, reader audit) in its own early plan, because it changes 245's reorder path and pgTAP 83.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Form state, live missing-translation lines, live readiness, dirty state, choice add/move/remove, D1/D2 dialogs | Browser (Svelte 5 component) | — | Pure UI state over uncontrolled kit inputs; read through form-level `input`/`change` events |
| Parsing and validating the posted form (zod + field codes) | Frontend server (form action) | Browser (same pure module for early errors) | The server must not trust the browser (ROADMAP standing rule: "zod validation from `@openvaa/app-shared`") |
| Semantic diff (type, category type, choices, bounds, scope) | Browser (opens D1) | Frontend server (re-checks against the re-read row, recommended) | The answer count can change after page load without bumping the question's version |
| `custom_data` merge (keep job keys, remove cleared keys) | Frontend server (read-merge-write under the version guard) | Database (`enforce_row_version` makes it atomic) | No RPC needed; see Pattern 2 |
| Refusing answer-breaking edits | Database (`validate_question_type_change`, OV012) | Frontend server (maps codes to message keys) | Single source of truth; never echo `error.message` (it names an entity UUID) |
| Choice and bounds shape rules | Database (`validate_question_choices`, P0001) | Browser and server zod (so P0001 is only a fallback) | UI-SPEC E1/E3 |
| Conflict detection | Database (`enforce_row_version`, OV007) | Frontend server (409 carries current row and counts) | 243 |
| Order-key arithmetic (midpoint, minimal-move diff, re-key) | `@openvaa/app-shared` pure util | Frontend server / writer calls it | D-06, D-07 |
| Atomic reorder write with stale check | Database (replacement RPC) | Writer (diff, one retry) | D-09 |
| Category-then-question ordering for readers | Database (`get_questions`) and `@openvaa/data` (`DataRoot.questions`) | Frontend (`sortQuestions` already category-first) | D-11 audit |

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Order key representation
- **D-01:** `sort_order` on `public.questions` and `public.question_categories` becomes **`double precision`**, through a new appended migration and the matching `apps/supabase/supabase/schema/103-questions.sql` change. Existing integer values carry over unchanged, so the order is the same before and after the migration. Other tables' `sort_order` (elections, constituencies, entities, nominations) stay `integer`: no ordering UI writes them.
- **D-02:** A new key is the **midpoint** of its two neighbours. Before the first row it is `first − 1`, after the last row `last + 1`, and in an empty list `0`. Readers keep sorting by `sort_order NULLS LAST, id`, so two admins who write the same key in parallel still get a deterministic order.
- **D-03:** The schemas that type `sort_order` as an integer loosen to a finite number: `packages/app-shared/src/data/schemas/questionAdmin.schema.ts` (`z.number().int()`), the interchange schema and table codec (`packages/app-shared/src/data/interchange/questionInterchange.schema.ts`, `questionInterchangeTable.ts` `codec: 'integer'`), `bySortOrderThenId`'s types if needed, and `db:types`. The interchange format must still read files that carry integers. The researcher checks whether the format version needs a bump.
- **D-04 — capacity (operator asked, answered):** moves to the top or bottom, and moves that land in different gaps, are effectively unlimited. Only repeated inserts into the **same** gap halve it each time: with doubles that is about 45 inserts near values of about 100 and about 52 near values of about 1.

#### Exhaustion
- **D-05:** When a midpoint cannot be told apart from a neighbour (that is, `a < mid < b` fails, or the gap falls below a chosen epsilon), the utility **re-keys only that sibling list**: one category's questions, or the project's categories. It spaces them evenly (for example as integers) and does so in the same write. It is never an error the admin sees.

#### Location: a generic utility
- **D-06:** The key logic is a **pure, generic utility in `@openvaa/app-shared`**, at `packages/app-shared/src/utils/`, beside `bySortOrderThenId`, exported through the package barrel. It has no Supabase, adapter or frontend imports (operator: "in the generic adminwriter, not supabase … or just a generic util"). It provides:
  - a key between two optional neighbours (D-02);
  - a **minimal-move diff**: given the stored rows `{ id, sort_order }` in stored order and the desired order of ids, it returns only the rows that must move and their new keys. It keeps a longest increasing subsequence in place and gives each other row a key between its new neighbours. It falls back to re-keying the list (D-05) when a gap is exhausted;
  - an even re-key of a list.
  It has plain unit tests: midpoint and edge cases, a move of one row writes exactly one row, a reversal, exhaustion triggers a re-key, the result sorted by `bySortOrderThenId` equals the desired order, and the input is not mutated.
- **D-07:** The Supabase admin writer and the editor's server actions *call* the utility; the adapter holds no key arithmetic. Phase 247's import and dev-seed can reuse it, which is a reuse note, not a 246 task.

#### Reorder write path (245's reorder, re-plumbed)
- **D-08:** The 245 reorder page keeps posting **the whole arrangement**: Save order and Discard keep their UX, focus and announcements unchanged. The writer reads the stored keys, runs the minimal-move diff (D-06) per sibling list and sends **only the moved rows with their new keys**.
- **D-09:** A replacement RPC (new migration; `admin_reorder_questions` is replaced, or a successor takes its place, as the planner decides) writes those keys **atomically**. It keeps 245's guarantees: the `project.edit_questions` check (42501), the shape check (22023), the row locks, the row-count shortfall refused whole with 42501, and a stale-view refusal with **OV013**. The stale check must still catch a set that changed since the page loaded. Because the payload now carries only moved rows, the RPC also receives the full arrangement, or its expected set, or the stored keys the diff was based on. The planner picks the cheapest of these that keeps OV013 sound. pgTAP is updated to match.
- **D-10:** Only moved rows are written, so only moved rows get a new version (`updated_at`). An editor open on an unmoved question no longer meets OV007 after someone else's reorder.

#### The project-wide question order invariant is dropped
- **D-11:** A question's `sort_order` orders it **only within its category**. 245's invariant, that question keys run across the project in category order, is dropped, so moving a category writes one row. Every reader that sorts questions must order by category position first and question position second. The researcher **audits every reader**: `get_questions` (`apps/supabase/supabase/schema/505-question-rpcs.sql`), `supabaseDataProvider` question reads, `@openvaa/data` (`QuestionCategory.questions` already sorts within a category; check `root.questions` and every consumer of a flat question list, such as voter question flow, results and contestant answer pages), the admin list and reorder models (`apps/frontend/src/lib/admin/questions/listModel.ts`, `reorderModel.ts`), export, and dev-seed. It fixes any reader that relied on the flat order. A voter-visible change in question order is a defect.
- **D-12:** Q-13 and Q-14 become trivial and stay as the UI-SPEC says: a new question, or a question moved into another category, gets `lastKeyInCategory + 1`, or `0` if the category is empty. UI-SPEC Q-14's rationale ("245 numbers `sort_order` across the project") is overtaken by D-11. The behaviour, last in the new category, is unchanged.
- **D-13:** A new category (`createQuestionCategory`, which today computes `max + 1`) uses the same utility. The result is the same, but it comes from one source.

### Claude's Discretion
- The exact module and function names, the epsilon, and the re-key spacing (D-05).
- The shape of the replacement RPC's stale-set evidence (D-09).
- Whether the data migration also normalises today's project-wide question keys to per-category keys. It is not required, because per-category sorting of the existing keys already gives the same order.

### Deferred Ideas (OUT OF SCOPE)
- Fractional keys for other ordered tables (elections, constituencies, entities, nominations): no admin ordering UI writes them yet.
- Phase 247 import and dev-seed adopting the D-06 utility for `sort_order`: a reuse note for 247's planner.

### UI contract (approved, not re-opened)
`246-UI-SPEC.md` is the binding visual and interaction contract (routes, test ids, copy, focus, Q-01 … Q-17 at their recommended options). This research does not restate it. It flags below (Pitfalls 1, 2 and 6, and Open Questions 1 and 2) the points where a literal reading of it would ship a defect.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| EDIT-01 | Create and edit a question of every type, with each type's own fields | `custom_data` keys per type (UI-SPEC T-2, confirmed in `supabaseDataProvider.ts` bounds lifting); `@openvaa/data` construction rules (Pitfall 1); Pattern 1 (form) and Pattern 2 (write); `createQuestion` with `question-` external id and last-in-category key |
| EDIT-02 | Stable choice ids and explicit `normalizableValue`; reorder changes neither | Choice ids keep their JSON type (Pitfall 3); choices are sent only when they changed; `semanticDiff` treats a move as non-semantic; the DB compares ids as JSON values (`validate_question_choices`) |
| EDIT-03 | Every localized field in every locale; missing translation visible | `projectLocales()`; reuse `questionReadiness` on the live form model (Pattern 3); merge submitted locales over stored (`mergeLocalizedField`, as `changedCategoryFields`) |
| EDIT-04 | External id on create, read-only after; scope and category edited; `custom_data` merged | `generateQuestionExternalId` beside `generateCategoryExternalId` (23505 retry once); immutability trigger in `500-external-id.sql`; Pattern 2 merge under OV007; `validate_question_category_project` (23514) |
| EDIT-05 | Confirmation naming answer count; localized refusals naming no candidate | `admin_question_answer_counts`; OV012 / P0001 / 23514 / 22023 / 42501 mapping (add `OV012` to `REFUSAL_CODES`); server-side re-check of the semantic diff (Pattern 4) |
| EDIT-06 | Leave guard; conflict offers reload | 245 list page `beforeNavigate` guard (`+page.svelte:646-673`); `CategoryForm` conflict and `invalidateAll` reload; 409 carries current row **and** counts |
| (D-01…D-13) | Ordering directive | Migration 00037, replacement RPC (Pattern 5), `orderKeys.ts` (Pattern 6), reader audit (table below) |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **E2E hard rule:** no failing, flaky or "did not run" test. Within the phase, use targeted `--project` runs (each new or rewritten test red first, then green, plus one green run per affected project after the plan's last code commit, recording count deltas and title pins). The phase's final plan makes one complete full run, judged against `tests/e2e-runs/245-full` (1088/1088 at `fc16f81ce`) plus summed deltas. A run with exit 8 and `VOID-host-suspend.txt` is not evidence.
- On this cloud box, run `openvaa-stack-up` before any `yarn db:*`, pgTAP or E2E run. `E2E_SLOW_HOST=1` is set (3 workers, 180 s).
- **Comment hygiene:** no history, no `.planning` / `D-NN` / plan references in code comments under `apps/ packages/ tests/ infra/`. `yarn assert:comment-hygiene` covers the reference forms.
- **Svelte 5 context rule:** never destructure a reactive accessor (`ctx.locale` is read as `ctx.locale`; `t` and `getRoute` may be destructured), and never alias `dataRoot`.
- **TypeScript strictly:** no `any`. Localization: every user-facing string in all seven locales, under `adminApp.questions.json` → `editor.*` only (245 ownership; 247 writes `adminApp.import.json`). WCAG 2.1 AA: unit `expectNoAxeViolations` and the E2E light and dark scans.
- **Schema change:** edit `schema/*.sql`, append one migration (next number **00037**), add a manifest line with its sha256, then run `yarn db:types`, `yarn db:lint:sql` and `yarn check:schema-equivalence`, and add pgTAP for each new refusal. At most one migration per phase, written late. 247 (same wave) takes its number at merge.
- **Admin writes:** `requireAdminAction` / `adminFormAction`, zod from `@openvaa/app-shared`, `SupabaseAdminWriter` on the admin's own session, never the service role. The editor edits raw rows, never `DataRoot` objects.
- **Kit markup gate:** `scripts/assert-admin-kit-markup.mjs` forbids raw `<button`, `<select`, `<textarea`, visible `<input`, `<dialog`, `btn` classes and `alert(` under `routes/admin/**` and `lib/admin/**` outside the kit. Hidden inputs are allowed.
- `.agents/code-review-checklist.md` applies to every plan.

## Standard Stack

No new dependency. Everything is in the tree.

### Core (existing)
| Library / module | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| SvelteKit form actions + `use:enhance` | in tree (SvelteKit 3) | Save action, 409/422 replies, `update({ reset: false })` | Pattern of `CategoryForm` [VERIFIED: codebase] |
| `zod` (via `@openvaa/app-shared`) | in tree | Row and payload schemas | ROADMAP standing rule [VERIFIED: codebase] |
| Admin kit (`lib/admin/components/*`) | 241 | `FormField`, `LocalizedField`, `CheckboxGroup`, `ConfirmDialog`, `ErrorSummary`, `StatusBanner`, `EmptyState` | KIT-02/03; markup gate [VERIFIED: codebase] |
| `createLiveAnnouncer` | `lib/components/input/liveAnnouncer.svelte.ts` | Choice move announcements | Used by 245 reorder [VERIFIED: codebase] |
| `SupabaseAdminWriter` | `lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` | All admin reads and writes | ROADMAP rule [VERIFIED: codebase] |
| PostgreSQL | 17 (`config.toml` `major_version = 17`) | `double precision` keys, triggers | [VERIFIED: codebase] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Read-merge-write under the version guard | A new `admin_save_question` RPC that merges `custom_data` in SQL | Uses this phase's single migration slot, which the ordering directive needs; no gain in atomicity because OV007 already serialises |
| `merge_question_custom_data` for the `custom_data` part | — | Two statements, not atomic with the column write; it cannot remove keys (`||` only); it does not check the version |
| `@openvaa/data` change for flat `root.questions` | Leave the flat getter as is | Today no voter-visible path reads the flat order (audit below), but the getter would then contradict D-11 silently |

**Installation:** none.

## Package Legitimacy Audit

No external package is installed by this phase. slopcheck not run (nothing to check).

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| — | — | — | — | — | — | No packages |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
 List page (245) ──name link / Add question?category=──►  R/questions/[questionId=uuid]  |  R/questions/new
                                                              │ load (server)
                                                              ▼
                                   writer.getQuestionForEditor(id)  ─┬─ questions (wide select: + custom_data, allow_open, required)
                                   writer.questionAnswerCounts()     ├─ categories (for select + category_type + scope line)
                                   readScopeChoices()                └─ elections / constituencies
                                                              │
                                                              ▼
   QuestionForm.svelte (uncontrolled kit inputs)  ── form-level input/change ──► questionForm.readForm(FormData) ─► live model
        │   ├─ missing-translation lines, readiness line (questionReadiness on live model)
        │   ├─ dirty = canonical(live) ≠ canonical(baseline)  ──► beforeNavigate / beforeunload guard (D2)
        │   └─ submit ─► browser zod ─(errors)─► ErrorSummary
        │                    │ ok
        │                    ▼
        │        semanticDiff(stored, live) non-empty AND answers ≠ 0 ─► D1 ConfirmDialog ─confirm─► requestSubmit (+confirmed flag)
        ▼
   ?/save (adminFormAction) ── parse (same module) ─► 422 field codes
        │ re-read row + counts
        ├─ updated_at ≠ expectedVersion ─────────────────────────────► 409 {changed, current, counts}  ─► C1 banner
        ├─ semantic changes + answers>0 + no confirmed flag ──────────► 409 {confirm, counts}            ─► D1 again
        ├─ changes = changedQuestionFields(stored, parsed)
        │   custom_data = applyPatch(stored.custom_data, set, remove)
        │   category changed? sort_order = keyAfter(maxKeyIn(newCategory))
        ▼
   writer.saveQuestion(id, changes, expectedVersion)  ── PostgREST UPDATE ... updated_at = expected ──► triggers:
        enforce_row_version (OV007) → set_updated_at → validate_question_category_project (23514)
        → validate_question_choices (P0001) → validate_question_type_change (OV012)
        ▼
   outcome → questionRefusals.ts → {saved | changed | answers | invalid | forbidden | not-found | failure} → banner key

 Reorder (245 page, unchanged UX) ─► ?/reorder ─► writer.reorderQuestions(arrangement)
        read stored {id, category_id, sort_order} ─► orderKeys.diffToMoves per sibling list ─► RPC(p_order, p_keys)
        RPC: 42501 → 22023 → lock → OV013 set check → OV013 resulting-order check → UPDATE moved rows only (row-count check)
        writer: on OV013 from the order check only, re-read and retry once
```

### Recommended Project Structure
```
packages/app-shared/src/utils/
├── orderKeys.ts            # keyBetween, diffToMoves, evenKeys (D-06)
└── orderKeys.test.ts
apps/frontend/src/lib/admin/questions/
├── questionForm.ts         # read/parse posted form, row→form, form→write, custom_data patch
├── semanticDiff.ts         # pure; used by the page (D1) and the action (re-check)
├── choiceId.ts             # `choice-` + 6 base-36, unique within the question
├── questionRefusals.ts     # outcome/SQLSTATE → message key; never a DB text
├── externalId.ts           # + generateQuestionExternalId (`question-` + 10 base-36)
└── components/
    ├── QuestionForm.svelte (+ .type.ts, .svelte.test.ts)
    ├── ChoiceEditor.svelte (+ .type.ts, .svelte.test.ts)
    ├── TypeSettings.svelte (+ .type.ts, .svelte.test.ts)
    └── SemanticChanges.svelte (+ .type.ts, .svelte.test.ts)
apps/frontend/src/routes/admin/(protected)/questions/
├── new/+page.server.ts, +page.svelte, page.server.test.ts, page.svelte.test.ts
└── [questionId=uuid]/+page.server.ts, +page.svelte, page.server.test.ts, page.svelte.test.ts
apps/supabase/supabase/
├── schema/103-questions.sql, schema/505-question-rpcs.sql   # double precision; RPC; get_questions order
├── migrations/00037_question_order_keys.sql                  # name at the planner's discretion
└── tests/database/83-admin-reorder-questions.test.sql (rewritten) [+ 84-… for new refusals if split]
```
The static `new` segment and the `uuid` matcher do not clash with `categories/` [VERIFIED: codebase, `src/params.ts` matchers and 245 routes].

### Pattern 1: Form modelled on CategoryForm (uncontrolled inputs, server-truth, remount on version)
**What:** Inputs are uncontrolled (`LocalizedField.values` is only the initial value). The component reads `initial` once with `untrack`. The page remounts the form (`{#key version}`) on every new stored version, so a 409 never wipes what the admin typed. A 409 `changed` carries `current`, and the hidden `expectedVersion` switches to `current.updated_at` ("Save again").
**When to use:** The whole editor.
**Source:** `apps/frontend/src/lib/admin/questions/components/CategoryForm.svelte:89-114, 225-246`, `routes/admin/(protected)/questions/categories/[categoryId=uuid]/+page.server.ts:66-111` [VERIFIED: codebase]

Differences from the category form that the planner must add:
- The 409 `changed` reply also carries the **current answer counts**, so D1 is judged against the newer row (UI-SPEC C1).
- The live derivations (missing lines, readiness, dirty, ranking note, scale warning, outside-scope warning) need values that the uncontrolled inputs do not expose. Put **one** `oninput`/`onchange` on the `<form>`. It reads `new FormData(formElement)` through the same pure reader the server uses and stores the result in one `$state` model. Every live line derives from that model, so browser and server never disagree. Events bubble out of `LocalizedField`'s fieldset and `FormField`, so no kit change is needed.

### Pattern 2: `custom_data` read-merge-write under the version guard (EDIT-04)
**What:** Inside `?/save`:
1. Re-read the row (wide select).
2. If `stored.updated_at !== expectedVersion`, reply 409 `changed` with the current row and counts. This is the cheap path; the database also enforces it.
3. Build `custom_data` = `{ ...stored.custom_data, ...set }` minus `remove`. `set` and `remove` hold only keys the form owns: the current type's panel keys, `allowOpen` when the row carries the override, and the previous type's panel keys on a type switch.
4. Send `custom_data` only when it differs from the stored value.
5. `.update({ ...changes, updated_at: expectedVersion })`.
**Why it is sound:** `enforce_row_version` compares `NEW.updated_at` with `OLD.updated_at` under the row lock. `merge_question_custom_data` and `merge_question_custom_data_locale` (the jobs) do not name `updated_at`, so `set_updated_at` bumps it. Any job or admin write between the re-read and the UPDATE therefore makes the UPDATE fail with OV007, and a job key can never be lost. [VERIFIED: codebase, `103-questions.sql:88-120`, `504-admin-rpcs.sql:11-31`]
**Example:**
```typescript
// Shape only; names are the planner's.
async saveQuestion(id: string, changes: QuestionWrite, expectedVersion: string): Promise<QuestionSaveOutcome> {
  const { data, error } = await this.scopedFrom('questions')
    .update({ ...pickQuestionFields(changes), updated_at: expectedVersion })
    .eq('id', id)
    .select('updated_at')
    .maybeSingle();
  if (error) {
    if (isRefusal(error, 'entityChanged')) return { type: 'changed' };        // OV007
    if (isRefusal(error, 'answersInvalidated')) return { type: 'answers' };   // OV012 (add to REFUSAL_CODES)
    if (isRefusal(error, 'forbidden')) return { type: 'forbidden' };          // 42501
    if (['P0001', '23514', '22023'].includes(error.code ?? '')) return { type: 'invalid' };
    reportRpcFailure('questions.update', error.code);                         // code only, never message
    return { type: 'failure' };
  }
  return data == null ? { type: 'not-found' } : { type: 'saved', version: data.updated_at };
}
```
`data == null` without an error means RLS hid the row or it was deleted. The category writer answers `failure` there (`versionedWriteOutcome`); the editor needs `not-found` for E5. Tell a deleted row from a forbidden one by the re-read in step 1, which answers `not-found`.

### Pattern 3: Missing translations and readiness from one rule (EDIT-03)
`questionReadiness(questionLike, projectLocales())` already encodes "Question always; short name and description once any locale has text; every choice label". The per-field "Missing in …" lines take their locales from the same reasons, so the list's "not ready" and the editor's "missing" cannot disagree. [VERIFIED: codebase, `lib/admin/questions/readiness.ts`] Readiness takes `choices` as a row-shaped array, so the live model must build the choices in row shape. `Intl.ListFormat(ctx.locale, { type: 'conjunction' })` joins the language names (UI-SPEC).

### Pattern 4: Semantic diff on both sides (EDIT-05)
`semanticDiff(storedRow, storedCategory, formModel, targetCategory) → Array<{ code, params }>` is pure. The browser uses it to open D1. **Recommended:** the server runs it again against the re-read row and the re-read counts, and refuses with `409 { type: 'confirm', changes, counts }` when it is non-empty, the total is > 0 or unknown, and the post lacks a hidden `confirmed` field (set only by D1's confirm). Answers arriving after the page loaded do not bump the question's `updated_at`, so the version guard alone cannot catch "counts were 0 at load, are 3 now". The UI reopens D1 with the server's counts; the UI-SPEC adds no new surface for this. [ASSUMED: design recommendation]

Rules to implement exactly (UI-SPEC D1):
- Compare scope as **sets**, with `null` ≡ `[]`, as `sameIdList` in `categoryForm.ts` does.
- Compare choices **by id**, never by position, so a move is never semantic.
- `categoryType` compares the stored category's `category_type` with the target category's, so a category change within one type is not semantic.

### Pattern 5: Replacement reorder RPC with a resulting-order stale check (D-09)
**Recommendation (Claude's discretion):** keep the name `admin_reorder_questions`. `DROP FUNCTION public.admin_reorder_questions(uuid, jsonb)` and create `admin_reorder_questions(p_project_id uuid, p_order jsonb, p_keys jsonb)`. Keeping the name means `assert-project-scoped-queries.mjs:327`, `refusalCodes.ts` and the writer keep their references. Leaving both signatures would make an overload, and PostgREST resolves overloads by argument names, so the old one must be dropped. [ASSUMED: PostgREST overload behaviour]
- `p_order`: unchanged shape and validation (the full arrangement), so the OV013 **set** check stays exactly as in 00036.
- `p_keys`: `{"categories":[{"id":uuid,"sort_order":number}], "questions":[…]}`, only the moved rows. Refuse with 22023 when it is not that shape, when an id is not a uuid, when an id appears twice, when an id is not in `p_order`, or when a number is out of range for `double precision`. Casting a huge jsonb number raises 22003, so catch it and re-raise as 22023.
- **Stale check:** after the locks and the set check, compute each row's effective key, `COALESCE(new, stored)`. Within the categories list and within each category's questions, rank by `key NULLS LAST, id` and compare the ranks with the positions in `p_order`. Any difference raises OV013. This one check covers a changed set, keys changed by a concurrent reorder between the writer's read and the RPC's lock, and a defect in the utility. It needs no extra evidence: `p_order` is already sent. [ASSUMED: design]
- Write: `UPDATE … SET sort_order = k.sort_order FROM keys k WHERE … AND sort_order IS DISTINCT FROM k.sort_order`, then compare the row count with the expected count (a shortfall is 42501), as in 00036.
- Writer: on `stale`, re-read the keys, diff again and call once more. This reproduces 245's last-writer-wins for an unchanged set, then answers `stale`. On a set change the second call refuses again, so the page still meets OV013 exactly as before.

```sql
-- Source: adapted from migrations/00036_admin_reorder_questions.sql; shape only.
WITH nk AS (
  SELECT (e ->> 'id')::uuid AS id, (e ->> 'sort_order')::double precision AS k
  FROM jsonb_array_elements(p_keys -> 'categories') AS e
), eff AS (
  SELECT qc.id, COALESCE(nk.k, qc.sort_order) AS k
  FROM public.question_categories qc LEFT JOIN nk ON nk.id = qc.id
  WHERE qc.project_id = p_project_id
), ranked AS (
  SELECT id, row_number() OVER (ORDER BY k NULLS LAST, id) AS pos FROM eff
)
SELECT EXISTS (
  SELECT 1 FROM ranked r
  JOIN unnest(v_category_ids) WITH ORDINALITY AS n(id, pos) ON n.id = r.id
  WHERE r.pos <> n.pos
) INTO v_order_changed;   -- questions: the same, PARTITION BY category_id, positions from p_order per category
```

### Pattern 6: Order-key utility (D-06)
```typescript
// packages/app-shared/src/utils/orderKeys.ts. Names and epsilon are the planner's.
export type KeyedRow = { id: string; sort_order: number | null };
export type KeyMove = { id: string; sort_order: number };

/** A key strictly between two optional neighbours: midpoint, first − 1, last + 1, or 0. Undefined when the gap is exhausted. */
export function keyBetween(before?: number | null, after?: number | null): number | undefined;

/** Even keys 0…n−1 for a list in its desired order; only rows whose key changes are returned. */
export function evenKeys(rows: ReadonlyArray<KeyedRow>, desired: ReadonlyArray<string>): Array<KeyMove>;

/** The fewest rows to rewrite so that `desired` is the order under bySortOrderThenId. */
export function diffToMoves(stored: ReadonlyArray<KeyedRow>, desired: ReadonlyArray<string>): Array<KeyMove>;
```
Algorithm notes [VERIFIED by reasoning; capacity measured with Node 24 on this box]:
- **Anchors** are a longest *strictly* increasing subsequence of the stored keys taken in desired order, skipping `null` keys. O(n log n) patience sorting. Strictness handles ties: of two rows that share a key, at most one is kept.
- A run of k non-anchor rows between anchors a and b gets keys **evenly spaced**, `a + (b − a)·i/(k+1)`, not repeated midpoints, which would halve the gap k times. Before the first anchor the keys are `first − k … first − 1`; after the last, `last + 1 … last + k`; with no anchors at all, `0 … n−1`.
- **Exhaustion:** if any new key fails `prev < key < next` (or a gap is below the chosen epsilon), return `evenKeys(all, desired)` for that list only (D-05).
- After this, the final keys of the list are strictly increasing in the desired order and none is null, so the id tie-break is never needed and the SQL check in Pattern 5 agrees with `bySortOrderThenId`.
- Capacity, measured: repeated midpoints into one gap stay distinct **52** times near 1 and **46** times near 100. This confirms D-04's ≈52 / ≈45.
- `JSON.stringify` and `String()` of a double round-trip exactly in JS, including the exponent form (`1e-7`). [VERIFIED: node]

### Anti-Patterns to Avoid
- **Reusing `updateQuestion`** for the editor. It is the job-path `custom_data` merge on the `DataWriter` interface. UI-SPEC T-3 forbids the name.
- **Rewriting `choices` on every save.** `validate_question_type_change` re-validates every stored answer whenever `choices IS DISTINCT FROM`. A re-serialisation that turns a numeric id into a string, or drops a non-edited key, invalidates answers (OV012) or silently orphans them. Send `choices` only when it differs semantically. Keep every unknown choice key (`AdminChoiceSchema` is `looseObject`).
- **Passing `updated_at` through `Date`.** It turns every save into a false OV007 (microsecond `timestamptz`).
- **Showing or logging `error.message`.** OV012's text names an entity UUID. Log the code only (`reportRpcFailure` takes the code).
- **`PreventNavigation`'s `window.confirm`** for the leave guard (UI-SPEC Q-12).
- **Key arithmetic in the adapter or in SQL** (D-07). The RPC only compares and writes.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Locale merge on save | A new merge | `mergeLocalizedField` (`lib/admin/contestants/localizedField.ts`), as `changedCategoryFields` uses it | Keeps locales the form does not show; a cleared locale removes the key |
| Scope set equality, unoffered entity types | New compare | Lift `sameIdList` and `withUnofferedTypes` from `categoryForm.ts` into a shared module | Same rule as the category form; `alliance` and `faction` stored types are kept |
| Readiness and missing-locale rule | A second rule | `questionReadiness`, `readinessMessages` | 245 list and editor must agree (UI-SPEC EDIT-03) |
| Version-guarded write outcome | New mapping | `versionedWriteOutcome` and `isRefusal` (extend with OV012) | One code table (`refusalCodes.ts`) |
| Leave guard | New mechanism | 245 list page `beforeNavigate` + `ConfirmDialog` + `beforeunload` (`+page.svelte:646-673`) | Proven focus and hold semantics |
| External id | New generator | Extend `externalId.ts` (`crypto.getRandomValues`, base 36, never uuid-like) | The interchange refuses uuid-like references |
| Order keys | Per-call `max + 1` | `orderKeys.ts` | D-06, D-13 |
| Live region | A new `aria-live` div | `createLiveAnnouncer` | Already used by the reorder controls |

**Key insight:** every hard guarantee (conflict, answer validity, choice shape, project boundary) already lives in a database trigger. The editor's job is to send the smallest correct UPDATE and to map the codes. A browser rule that duplicates a trigger is a usability aid, not the guard.

## Runtime State Inventory

(The ordering directive is a type change and a re-plumbing of shipped behaviour, so the inventory applies.)

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `questions.sort_order` and `question_categories.sort_order` integers in every database (local, CI, staging). 245's RPC wrote project-wide question keys (0…n across categories). | `ALTER COLUMN … TYPE double precision` carries the values over exactly. No data rewrite is required: a per-category sort of project-wide keys gives the same order. Normalising is optional (discretion); recommend **not** doing it (fewer rows touched, nothing else gains). |
| Live service config | None. No dashboard or UI-held config references `sort_order` (verified: grep of `infra/`, `apps/supabase` config). | None |
| OS-registered state | None (not an OS-level concern). | None |
| Secrets / env vars | None. | None |
| Build artifacts / generated | `packages/supabase-types/src/database.ts`: `admin_reorder_questions` Args gain `p_keys`; the `sort_order` type stays `number \| null`. `assert-project-scoped-queries.mjs:327` registry entry. `apps/frontend/src/lib/types/generated/translationKey.ts` (new `editor.*` keys). | `yarn db:types`; update the registry only if the RPC is renamed; `generate:translation-key-type` |

### D-11 reader audit (every reader of question order)

| Reader | Today | Effect of per-category keys | Action |
|--------|-------|-----------------------------|--------|
| `get_questions` (`505-question-rpcs.sql`) | `jsonb_agg(… ORDER BY q.sort_order NULLS LAST, q.id)` (flat) | Payload order interleaves categories; no consumer depends on the payload order (the provider re-sorts) | Order by the category's `sort_order NULLS LAST, category_id`, then `q.sort_order NULLS LAST, q.id`, in the same migration; update pgTAP 83 "voter read path…" |
| `supabaseDataProvider._getQuestionData` | `.sort(bySortOrderThenId)` flat; `toDataObject` maps `sort_order → order` | `DataRoot` re-sorts anyway | Optional: sort category-first for clarity |
| `DataRoot.questions` / `getCollectionAsArray('questions')` (`packages/data/src/root/dataRoot.ts:210,227`) | Flat `order` sort | **Changes**: flat list interleaves | Recommend sorting questions by category order, then `order`, then id (the comparator `sortQuestions` already uses) |
| `DataRoot.findQuestions()` with no type and no filters | Returns `this.questions` | Follows the above | Fixed by the above |
| `Entity.answeredQuestions` (`entity.ts:52`) | `root.questions.filter` | Follows the above; its only UI reader, `EntityDetails`, re-sorts with `sortQuestions` (category-first) | Fixed by the above; no visible change |
| `QuestionCategory.questions` | Filter + `sort(order)` within the category | Correct | None |
| `findQuestions` with filters, `getQuestionsByType`, `Election.getQuestions`, `Nomination.applicableQuestions` | Category `flatMap` | Correct | None |
| Voter and contestant rollup (`lib/contexts/utils/questionRollup.ts`) | Category `flatMap` | Correct; voter flow, results and contestant pages read these lists | None |
| `sortQuestions` (`lib/utils/sorting.ts:29`) | Category order, then question | Correct | None |
| Admin `listModel.ts:73-82`, `reorderModel.ts:30-36` | Group by category, `bySortOrderThenId` within | Correct | None |
| Admin jobs (`condenseArguments`, `generateQuestionInfo`) | `findQuestions({ type: 'opinion', … })` | Category-first | None |
| Interchange export `fromStoredRows.ts` | Copies `sort_order` | Value now means "position in category"; files with integers still parse | Widen to a finite number (D-03); reuse note for 247 |
| dev-seed `QuestionsGenerator` (`sort_order: i` while rotating categories) | Already interleaves categories in the flat order | Per-category order unchanged; the flat order becomes category-first through `DataRoot` | None (reuse note for 247) |
| e2e `base.ts` template | Per-category consistent (info 0–12, opinion 100+) | Same order | None |
| E2E fixture `adminQuestions.fixture.ts` (records and restores base `sort_order`; `byStoredOrder`) | Numeric | Works with doubles | None; the restore hook becomes nearly idle because only moved rows change |

**Voter-visible order:** no change [VERIFIED: codebase audit]. Every voter, results and contestant surface reaches questions through category-first paths.

## Common Pitfalls

### Pitfall 1: A saved question can make `@openvaa/data` throw for every voter
**What goes wrong:** `NumberQuestion` throws `DataProvisionError` when `min` and `max` are both set and `range === 0`. `SingleChoiceOrdinalQuestion` throws when every choice has the same `normalizableValue`, and gives NaN coordinates when one is missing. `ChoiceQuestion` throws on invalid ids. The database refuses none of these. [VERIFIED: codebase, `numberQuestion.ts:32`, `singleChoiceOrdinalQuestion.ts:59-62`, `choiceQuestion.ts:25`]
**Why it matters:** The UI-SPEC's P2 rule is "lowest ≤ highest", which admits `min === max`. Its CH6 makes duplicate values a warning only, which admits all-equal values with two choices. A published question saved that way reaches `get_questions` and fails question loading. [ASSUMED: the blast radius, i.e. that one bad question fails the whole question load rather than being skipped]
**How to avoid:** Server and browser refuse `min === max` (strict `<`) and an ordinal question whose values are all equal. A finite number is required for every ordinal value (CH7 already requires a value). Unit-test both. See Open Question 1 for the copy.

### Pitfall 2: Answers cannot be written to an owned draft question (E2E design)
**What goes wrong:** `105-answers.sql:18,51` refuses an answer to a draft question, or to one in a draft category, with OV011 **for every writer**. The `admin-questions` spec owns only rows in draft categories, and `voter-journey` runs in the same scheduling phase (`PERM_CHAIN_ANCHOR`). [VERIFIED: codebase]
**Why it matters:** The UI-SPEC E2E list needs "an answered question's label and value change … confirm writes". An owned answered question needs a publish → answer → draft window that a concurrent voter spec could observe. The project rules allow no flaky test.
**How to avoid:** See Open Question 2. The OV012 refusal test and the D1 Cancel test can use a **base** answered question, because a refused or cancelled save writes nothing. 245 already does this for the delete dialog (`baseAnsweredQuestion()`).

### Pitfall 3: Choice ids lose their JSON type
**What goes wrong:** Stored ids can be numbers (`AdminChoiceSchema` allows `string | number`; `validate_question_choices` compares them as JSON values). Posting them as input names and reading them back makes every id a string. The next save then changes `choices`, and every stored answer `"value": 1` stops matching the new `"1"` (OV012, or silent orphaning on a type the trigger does not re-check).
**How to avoid:** Carry the ids as JSON in the hidden `choices.order` (for example `[{"key":"c0","id":1},…]`) and name inputs by a form-local key (`choices.c0.label.<locale>`), never by the raw id. A raw id may contain `.` and would split a naive `name.split('.')`. Unit-test a numeric-id round trip.

### Pitfall 4: The 409 must carry the counts too
**What goes wrong:** After a conflict, "Save again" re-evaluates D1 against the newer row, but the page still holds the counts from load.
**How to avoid:** The `changed` reply carries `{ current, counts }`, and the semantic baseline switches to `current` (UI-SPEC C1).

### Pitfall 5: `data == null` after an update is not always a failure
Under RLS, an UPDATE that matches no visible row returns no row and no error. Distinguish deleted (re-read answers `not-found`: E5 banner) from forbidden (E4) and from failure (E6) by the re-read the action already does before writing.

### Pitfall 6: Semantic "choice label" fires on filling a translation
UI-SPEC D1 `choiceLabel` says "a stored choice's label differs in **any** locale". Filling a missing `sv` label of an answered question therefore asks D1. This is faithful to the contract but likely noisy (Open Question 3). Ruled by the operator as D-15 (2026-12-15): empty → text is not semantic; implemented by 246-16.

### Pitfall 7: The leave guard and the form's own navigations
`use:enhance` + `update()` does not call `beforeNavigate`, but the create redirect does (a `goto`). Set a `leaving`/`saving` flag before the redirect, skip `navigation.type === 'leave'` (that is `beforeunload`'s job), and re-baseline the dirty state after a successful save and after Reload. On browser-back (`popstate`), `navigation.cancel()` restores the entry, and confirming then calls `goto(target)`, which pushes rather than pops. This matches 245's list guard and is acceptable.

### Pitfall 8: Type switch must remove the old panel's keys and keep choices out of non-choice types
On save, a non-choice type writes `choices: null`. The `remove` set includes every panel key of the previous type (UI-SPEC "Switching type"). A switch to a choice type with no choices seeds two empty choices (the database minimum). Without this, `validate_question_choices` refuses with P0001, which the admin sees only as E3.

### Pitfall 9: Ranking bounds vs choice count
For `preferenceOrder`, `validate_question_choices` refuses bounds outside 1…n **on every write**. Removing choices below a stored `maxSelections` is P0001. The browser must clamp or flag Most ranked against the live choice count (UI-SPEC P6 `max` = current count).

### Pitfall 10: Migration ordering and dropped signature
`ALTER TABLE … ALTER COLUMN sort_order TYPE double precision` rewrites both tables. No index or view depends on the column [VERIFIED: grep of `200-indexes.sql` and `schema/`]. `DROP FUNCTION` the old two-argument RPC **before** the CREATE, revoke from PUBLIC and anon, and grant to authenticated, as 00036 did. `check:schema-equivalence` compares the built databases, so the `schema/` copy must create only the new signature.

### Pitfall 11: Interchange table codec cannot read fractional keys
`questionInterchangeTable.ts` decodes `sort_order` with `INTEGER_PATTERN` (`-?\d+`). An exported `0.5` or `1e-7` would come back as `invalid_integer`. Give `sort_order` a `number` codec that accepts decimal and exponent forms and checks `Number.isFinite`. Keep `integer` for `format_version` and `election_rounds`. A new issue code (`invalid_number`) would need a message in 247's catalogue, so reusing the existing code or adding it is a coordination point with 247.

## Code Examples

### Error-code table extension
```typescript
// apps/frontend/src/lib/api/adapters/supabase/utils/refusalCodes.ts: add, with its doc line in the header list
answersInvalidated: 'OV012', // validate_question_type_change in 105-answers.sql
```

### Create with last-in-category key and an external-id retry (EDIT-04, D-12)
```typescript
// Shape only. The insert stamps project_id through scopedFrom.
const { data: last } = await this.scopedFrom('questions')
  .select('sort_order').eq('category_id', fields.category_id)
  .order('sort_order', { ascending: false, nullsFirst: false }).limit(1);
const sortOrder = keyBetween(last?.[0]?.sort_order ?? undefined, undefined); // last + 1, or 0
for (let attempt = 0; attempt < 2; attempt++) {
  const { data, error } = await this.scopedFrom('questions')
    .insert({ ...pickQuestionFields(fields), draft: true, external_id: generateQuestionExternalId(), sort_order: sortOrder })
    .select('id').single();
  if (!error) return { type: 'created', id: data.id };
  if (isRefusal(error, 'duplicate')) continue;          // 23505 external id: retry once
  // forbidden / invalid / failure as in createQuestionCategory
}
```
Source: `supabaseAdminWriter.ts:1138-1166` (`createQuestionCategory`) [VERIFIED: codebase]

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Reorder rewrites every row's position (0…n, project-wide question keys) | Fractional keys; only moved rows written | This phase | Unmoved rows keep their version (D-10); one-row moves write one row |
| `sort_order integer` | `double precision` for questions and categories | This phase (00037) | The TS type is still `number`; schemas drop `.int()` |

**Deprecated/outdated:** 00036's documented invariant that "question `sort_order` runs across the project in category order". The schema comment and the pgTAP assertion `REORDER: question sort_order runs 0-based across the project…` must be rewritten, not kept.

## Interchange format version (D-03 question)

**No bump needed.** Format v1 exists only on this unmerged branch: `QUESTION_INTERCHANGE_VERSION` is absent from `origin/main` and `origin/akita-ship-wip` [VERIFIED: `git show`; the local remote refs may be stale, so recheck at 248 close]. The change only widens the schema (integer ⊂ finite number), so every existing v1 file, including `fixtures/allQuestionTypes.v1.json`, still parses. No released reader exists that a fractional key could break. Widen `OptionalIntegerSchema` for `sort_order` only. `election_rounds` stays integer.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | A single `DataProvisionError` from one question fails the voter question load as a whole | Pitfall 1 | If it is caught per question, the impact is one missing question, but the refusal is still right |
| A2 | PostgREST resolves RPC overloads by named arguments, so the old two-argument signature must be dropped | Pattern 5 | If wrong, leaving it is merely untidy; dropping it is still correct |
| A3 | A server-side semantic re-check (409 `confirm`) is wanted beyond the UI-SPEC's client dialog | Pattern 4 | Without it, an answer arriving after page load bypasses D1; with it, one extra reply type |
| A4 | The resulting-order check is the cheapest sound stale evidence | Pattern 5 | An alternative (stored keys sent back) is equally sound with a larger payload |
| A5 | PostgreSQL 17 outputs `float8` and `jsonb` numbers in shortest round-trip form, so keys survive PostgREST exactly | Pattern 6 | If not, a key read back could differ in the last bit; the diff then still produces a valid order (it compares, it does not hash), so the risk is cosmetic. The postgresql.org docs could not be reached from this session (network allowlist) |
| A6 | `DataRoot.questions` category-first sorting has no consumer that relies on the flat order | Reader audit | The audit found none in `apps/frontend/src` or `packages/*/src`; tests in `packages/data` may need updated expectations |

## Open Questions (RESOLVED)

1. **Copy for the two refusals the UI-SPEC lacks (Pitfall 1).**
   - What we know: number `min === max` and ordinal "all values equal" break `@openvaa/data`. The approved `editor.errors.*` list has `minAboveMax` ("The smaller limit must not be above the larger.") and no flat-scale key.
   - What's unclear: whether the operator accepts two added `editor.*` keys, for example `editor.errors.rangeEmpty` and `editor.errors.scaleFlat`.
   - Recommendation: add them (seven locales, `editor.*` subtree, which the ownership note allows) and record the deviation in the plan. The alternative, refusing with the existing generic `editor.refused.invalid`, is less helpful.
   - **RESOLVED:** 246-01 adds `editor.errors.rangeEmpty` and `editor.errors.scaleFlat` in seven locales as a recorded UI-SPEC deviation; 246-05 refuses both cases in browser and server validation.

2. **How E2E gets an owned answered question (Pitfall 2).**
   - What we know: answers to drafts are refused for every writer. `voter-journey` is concurrent with `admin-questions`.
   - Options: (a) a short publish → answer → draft window in the fixture, which races `voter-journey` counts and is not acceptable unless proven invisible; (b) test "confirm writes" on a **base** answered question with a change no concurrent spec reads (for example a choice label in a project locale that no voter spec renders), restored and asserted by an `afterEach` hook like the 245 `sort_order` restore; (c) verify "confirm writes" on an owned question at the unit and pgTAP level only, and E2E-test D1 open and Cancel on a base question.
   - Recommendation: (b) if the planner can show which locales concurrent specs render; otherwise (c), stating why in the plan.
   - **RESOLVED:** 246-12 takes option (c). Option (b) has no sound field: the editor renders label inputs only for `staticSettings.supportedLocales` (`en`, `fi`, `sv`, through `projectLocales()`), so a Danish label cannot be set in the browser; `en` labels of the base answered choice questions are asserted by `voter-journey` and `contestant-journey`; and `fi`/`sv` labels of every base answered question are rendered and measured by `contestant-entry-phone` (profile, questions overview, longest question and preview of CA-AA-1, which is nominated in every base constituency, opened in `fi` and `sv`). All three projects are in `PERM_CHAIN_ANCHOR` with `admin-questions`. "Confirm writes" is therefore proven by the 246-10 component test (Confirm sets `confirmed=true` and submits), the 246-09 route test (`confirmed=true` → write), the 246-07 writer test and a pgTAP cell pair in `81-question-integrity-guards.test.sql` (a relabel of an answered question's choices, every id kept, is accepted and keeps its answers); in the browser, D1 opens with the counts and Cancel writes nothing on a base answered question, and the OV012 test confirms D1 and reaches the database. 246-12 Task 1 re-runs this audit and records `verdict: option-c`.

3. **D1 `choiceLabel` on a filled-in translation (Pitfall 6).** Recommend treating "empty → text" in a locale as non-semantic, which is an operator ruling because the UI-SPEC is approved. Until ruled, implement the contract as written.
   - **RESOLVED (operator, D-15, 2026-12-15):** filling in a choice label in a locale whose stored text was empty or missing is not semantic; changing or clearing a non-empty label still is. 246-06 first implemented the contract as written; 246-16 implements the ruling in `semanticDiff` (browser and server re-check) with unit, component and server tests.

4. **Migration number versus 247.** The next number on this branch is 00037. If 247 also appends one, the numbers are taken at merge in wave order. Recheck `origin/feat/voter-production-readiness` (locally it shows 00027 as its last) before the phase closes.
   - **RESOLVED:** 246-01 records the number taken (`Migration: NNNNN` in `246-numbers.md`, 00037 expected) after checking every ref; 246-04 writes the migration under that number; 246-15 re-checks every ref, including 247's, before the full run.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, vitest | ✓ | 24.21.0 | — |
| vitest | unit tests | ✓ | workspace | — |
| Docker | Supabase, pgTAP, E2E | ✓ (binary; daemon not started) | — | `openvaa-stack-up` starts it |
| Supabase CLI | `db:*`, `test:db`, types | ✓ | `/usr/local/bin/supabase` | — |
| psql | ad-hoc checks | ✓ | — | — |
| Playwright browsers | E2E | assumed installed by the cloud setup | — | `yarn playwright install` |

**Missing dependencies with no fallback:** none. **With fallback:** the Docker daemon, started by `openvaa-stack-up`.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest (unit, jsdom + `expectNoAxeViolations` for components); pgTAP via `supabase test db`; Playwright via `tests/scripts/e2e-run.sh` |
| Config file | `apps/frontend/vitest.config.ts`; `packages/app-shared` and `packages/data` vitest defaults; `tests/playwright.config.ts` |
| Quick run command | `cd apps/frontend && npx vitest run src/lib/admin/questions "src/routes/admin/(protected)/questions" src/lib/api/adapters/supabase/adminWriter` |
| Full suite command | `yarn test:unit` and `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/246-full --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| D-02/05/06 | keyBetween edges, one-row move = one move, reversal, exhaustion re-key, result order = desired, no mutation, ties and nulls | unit | `cd packages/app-shared && npx vitest run src/utils/orderKeys.test.ts` | ❌ Wave 0 |
| D-03 | `sort_order` fractional accepted; integers still parse; CSV `number` codec round trip incl. `1e-7` | unit | `cd packages/app-shared && npx vitest run src/data/schemas/questionAdmin.schema.test.ts src/data/interchange` | ✅ (extend) |
| D-01/09/10 | 22023 bad keys, OV013 set change and order mismatch, 42501 shortfall, only moved rows written (one-row move writes one row; others keep `updated_at`), `get_questions` category-first | pgTAP | `yarn workspace @openvaa/supabase test:db supabase/tests/database/00-helpers.test.sql supabase/tests/database/83-admin-reorder-questions.test.sql` | ✅ (rewrite) |
| D-08 | Writer diffs per sibling list, sends only moves, retries once on stale | unit | `cd apps/frontend && npx vitest run src/lib/api/adapters/supabase/adminWriter` | ✅ (extend) |
| D-11 | `DataRoot.questions` category-first | unit | `cd packages/data && npx vitest run src/root` | ✅ (extend) |
| MANAGE-03 regression | 245 reorder E2E stays green | e2e | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/246-NN-aq --no-db-reset --no-watch --project admin-questions` | ✅ |
| EDIT-01 | Per-type parse and validation (P1–P6), type switch removes the old keys, `min<max`, ordinal not flat | unit | `cd apps/frontend && npx vitest run src/lib/admin/questions/questionForm.test.ts` | ❌ Wave 0 |
| EDIT-01 | Create one per panel family, stored values asserted | e2e | `… --project admin-questions` | ✅ spec (extend) |
| EDIT-02 | Ids and values unchanged after move; numeric id round trip; `choiceId` uniqueness | unit + e2e | `npx vitest run src/lib/admin/questions/{choiceId,semanticDiff,questionForm}.test.ts src/lib/admin/questions/components/ChoiceEditor.svelte.test.ts` | ❌ Wave 0 |
| EDIT-03 | Missing lines appear and disappear; readiness line; locale merge keeps unshown locales | unit + e2e | `npx vitest run src/lib/admin/questions/components/QuestionForm.svelte.test.ts` | ❌ Wave 0 |
| EDIT-04 | `custom_data` patch keeps job keys and removes cleared keys; allowOpen column and override equal; external id `question-` + 10; read-only afterwards; 23505 retry | unit + e2e (fixture writes a job key via `merge_question_custom_data`, then saves) | `npx vitest run src/lib/admin/questions/questionForm.test.ts src/lib/admin/questions/externalId.test.ts "src/routes/admin/(protected)/questions/[questionId=uuid]/page.server.test.ts"` | ❌ Wave 0 |
| EDIT-05 | Every semantic code; move, text and same-type category change not semantic; OV012/P0001/23514/42501 → keys, raw text never reaches output; server `confirm` re-check | unit + e2e (base answered question: D1 opens with counts and Cancel writes nothing; bound tightening → `editor.refused.answers`, page has no UUID or candidate name) | `npx vitest run src/lib/admin/questions/{semanticDiff,questionRefusals}.test.ts` | ❌ Wave 0 |
| EDIT-06 | Dirty compare; guard holds when dirty and not when clean; 409 → banner, Reload, Save again | unit + e2e (fixture bumps version) | `… --project admin-questions` | ✅ spec (extend) |
| a11y | New/edit/D1/D2/conflict/ErrorSummary light and dark; `admin-a11y-scan` +2 | e2e | `… --project admin-a11y-scan` | ✅ (extend) |
| Gates | schema, types, catalog, kit markup, hygiene | static | `yarn db:lint:sql && yarn check:schema-equivalence && yarn assert:migrations-frozen && yarn assert:rpc-nullability && yarn assert:project-scoped-queries && yarn assert:i18n-catalog-namespaces && yarn assert:admin-kit-markup && yarn assert:comment-hygiene && yarn assert:a11y-scan-wiring` | ✅ |

Targeted E2E projects for this phase: `admin-questions` and `admin-a11y-scan` (editor and reorder), plus **`voter-journey`** and **`contestant-journey`** after the migration and reader changes (`get_questions`, `DataRoot.questions`), because those projects drive routes the change serves.

### Sampling Rate
- **Per task commit:** the quick run command, plus the app-shared or data unit file touched.
- **Per plan close:** pgTAP for the touched tests, the gates line, and one targeted `e2e-run.sh … --project <p>` per affected project (the wrapper keeps only its last `--project`, so one run per project).
- **Phase gate:** one complete full run `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/246-full --no-db-reset --no-watch`, not void, judged against `245-full` (1088) plus the summed deltas.

### Wave 0 Gaps
- [ ] `packages/app-shared/src/utils/orderKeys.test.ts`
- [ ] `apps/frontend/src/lib/admin/questions/{questionForm,semanticDiff,choiceId,questionRefusals}.test.ts`
- [ ] Component tests: `QuestionForm`, `ChoiceEditor`, `TypeSettings`, `SemanticChanges` `.svelte.test.ts`; `QuestionCategorySection` with `emptyAction`
- [ ] Route tests: `questions/new/page.server.test.ts`, `questions/[questionId=uuid]/page.server.test.ts` (+ `page.svelte.test.ts`)
- [ ] pgTAP 83 rewritten for the new signature (the plan count changes)
- [ ] `adminQuestions.fixture.ts`: owned questions per type, a job-key write, a version bump, the base answered question per choice type (multiple-choice and ranking for OV012)

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (existing session) | — |
| V3 Session Management | no | — |
| V4 Access Control | yes | `adminFormAction` / `requireAdminAction`; RLS `admin_insert/update_questions` (`project.edit_questions`); RPC `user_can` check; `scopedFrom` stamps and filters `project_id` |
| V5 Input Validation | yes | zod schemas from `@openvaa/app-shared`; the server re-parses everything (ids within project scope choices, category among the project's categories); DB triggers as backstop |
| V6 Cryptography | no (random ids only) | `crypto.getRandomValues` for external and choice ids (not secrets) |
| V7 Error handling / logging | yes | Codes only; never echo or log `error.message` (OV012 names entity UUIDs) |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Cross-project category reference by a crafted post | Tampering | Server checks the category id against the project's list; `validate_question_category_project` raises 23514 |
| Lost update over a job or other admin | Tampering | `enforce_row_version` OV007 with the exact version string |
| Information disclosure through DB error text (entity UUID) | Information disclosure | `questionRefusals.ts` maps codes; test asserts no UUID in page text |
| Crafted reorder keys (NaN, huge, foreign ids) | Tampering | RPC shape checks (22023), membership in `p_order`, resulting-order OV013 |
| Service-role escalation | Elevation | Admin's own session only (ROADMAP rule) |

## Sources

### Primary (HIGH confidence, read in this session)
- `apps/supabase/supabase/migrations/00036_admin_reorder_questions.sql`, `schema/103-questions.sql`, `105-answers.sql`, `301-auth-functions.sql`, `501-bulk-operations.sql`, `504-admin-rpcs.sql`, `505-question-rpcs.sql`, `tests/database/83-admin-reorder-questions.test.sql`, `migrations.manifest.json`, `apps/supabase/README.md`
- `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts`, `utils/refusalCodes.ts`, `dataProvider/supabaseDataProvider.ts`
- `apps/frontend/src/lib/admin/questions/*` (categoryForm, readiness, listModel, reorderModel, externalId, CategoryForm.svelte), `routes/admin/(protected)/questions/**`, `lib/contexts/utils/questionRollup.ts`, `lib/utils/sorting.ts`, `lib/dynamic-components/entityDetails/EntityDetails.svelte`
- `packages/app-shared/src/data/schemas/questionAdmin.schema.ts`, `data/interchange/*`, `utils/bySortOrderThenId.ts`
- `packages/data/src/root/dataRoot.ts`, `objects/questions/**`, `utils/order.ts`
- `packages/dev-seed/src/generators/QuestionsGenerator.ts`, `templates/e2e/base.ts`
- `tests/playwright.config.ts`, `tests/tests/specs/admin/admin-questions.spec.ts`, `tests/tests/fixtures/admin/adminQuestions.fixture.ts`
- Phase artefacts: `246-CONTEXT.md`, `246-UI-SPEC.md`, `245-VERIFICATION.md`, `STATE.md`, `ROADMAP.md`, `REQUIREMENTS.md`
- Node 24 measurement of double midpoint capacity and number stringification

### Secondary / Tertiary
- None. Web access to postgresql.org was blocked in this session (A5).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. Nothing new; everything is read on the tree.
- Architecture: MEDIUM-HIGH. The patterns are proven by 245; the RPC stale check and the server-side D1 re-check are recommendations.
- Pitfalls: HIGH for 1–5 and 8–11 (code read); MEDIUM for 6–7 (behavioural judgement).

**Research date:** 2026-12-14
**Valid until:** 2027-01-13, or the next rebase onto `akita-ship-wip` or v2.20, whichever is first
