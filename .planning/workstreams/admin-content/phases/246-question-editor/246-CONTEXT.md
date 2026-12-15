# Phase 246: Question Editor - Context

**Gathered:** 2026-12-14
**Status:** Ready for planning

<domain>
## Phase Boundary

An admin creates and edits any question, of any type and in every locale, without silently changing what candidates' stored answers mean (EDIT-01 … EDIT-06, ROADMAP § Phase 246). The editor's visual and interaction contract is the approved `246-UI-SPEC.md` and is not re-opened here.

This discussion adds one operator directive to the phase: **every ordering write uses fractional order keys, so moving one row never rewrites the rows around it.** That covers the editor's own placements (a new question last in its category, Q-13; last in the new category after a category change, Q-14) and also the category and question reorder Phase 245 shipped (`admin_reorder_questions`, migration 00036). The reorder page's UX stays as 245 built it.

Choice order inside a question is out of this directive: choices are a jsonb array whose order is the array order, and they keep stable ids (EDIT-02).

</domain>

<decisions>
## Implementation Decisions

### Order key representation
- **D-01:** `sort_order` on `public.questions` and `public.question_categories` becomes **`double precision`**, through a new appended migration and the matching `apps/supabase/supabase/schema/103-questions.sql` change. Existing integer values carry over unchanged, so the order is the same before and after the migration. Other tables' `sort_order` (elections, constituencies, entities, nominations) stay `integer`: no ordering UI writes them.
- **D-02:** A new key is the **midpoint** of its two neighbours. Before the first row it is `first − 1`, after the last row `last + 1`, and in an empty list `0`. Readers keep sorting by `sort_order NULLS LAST, id`, so two admins who write the same key in parallel still get a deterministic order.
- **D-03:** The schemas that type `sort_order` as an integer loosen to a finite number: `packages/app-shared/src/data/schemas/questionAdmin.schema.ts` (`z.number().int()`), the interchange schema and table codec (`packages/app-shared/src/data/interchange/questionInterchange.schema.ts`, `questionInterchangeTable.ts` `codec: 'integer'`), `bySortOrderThenId`'s types if needed, and `db:types`. The interchange format must still read files that carry integers. The researcher checks whether the format version needs a bump.
- **D-04 — capacity (operator asked, answered):** moves to the top or bottom, and moves that land in different gaps, are effectively unlimited. Only repeated inserts into the **same** gap halve it each time: with doubles that is about 45 inserts near values of about 100 and about 52 near values of about 1.

### Exhaustion
- **D-05:** When a midpoint cannot be told apart from a neighbour (that is, `a < mid < b` fails, or the gap falls below a chosen epsilon), the utility **re-keys only that sibling list**: one category's questions, or the project's categories. It spaces them evenly (for example as integers) and does so in the same write. It is never an error the admin sees.

### Location: a generic utility
- **D-06:** The key logic is a **pure, generic utility in `@openvaa/app-shared`**, at `packages/app-shared/src/utils/`, beside `bySortOrderThenId`, exported through the package barrel. It has no Supabase, adapter or frontend imports (operator: "in the generic adminwriter, not supabase … or just a generic util"). It provides:
  - a key between two optional neighbours (D-02);
  - a **minimal-move diff**: given the stored rows `{ id, sort_order }` in stored order and the desired order of ids, it returns only the rows that must move and their new keys. It keeps a longest increasing subsequence in place and gives each other row a key between its new neighbours. It falls back to re-keying the list (D-05) when a gap is exhausted;
  - an even re-key of a list.
  It has plain unit tests: midpoint and edge cases, a move of one row writes exactly one row, a reversal, exhaustion triggers a re-key, the result sorted by `bySortOrderThenId` equals the desired order, and the input is not mutated.
- **D-07:** The Supabase admin writer and the editor's server actions *call* the utility; the adapter holds no key arithmetic. Phase 247's import and dev-seed can reuse it, which is a reuse note, not a 246 task.

### Reorder write path (245's reorder, re-plumbed)
- **D-08:** The 245 reorder page keeps posting **the whole arrangement**: Save order and Discard keep their UX, focus and announcements unchanged. The writer reads the stored keys, runs the minimal-move diff (D-06) per sibling list and sends **only the moved rows with their new keys**.
- **D-09:** A replacement RPC (new migration; `admin_reorder_questions` is replaced, or a successor takes its place, as the planner decides) writes those keys **atomically**. It keeps 245's guarantees: the `project.edit_questions` check (42501), the shape check (22023), the row locks, the row-count shortfall refused whole with 42501, and a stale-view refusal with **OV013**. The stale check must still catch a set that changed since the page loaded. Because the payload now carries only moved rows, the RPC also receives the full arrangement, or its expected set, or the stored keys the diff was based on. The planner picks the cheapest of these that keeps OV013 sound. pgTAP is updated to match.
- **D-10:** Only moved rows are written, so only moved rows get a new version (`updated_at`). An editor open on an unmoved question no longer meets OV007 after someone else's reorder.

### The project-wide question order invariant is dropped
- **D-11:** A question's `sort_order` orders it **only within its category**. 245's invariant, that question keys run across the project in category order, is dropped, so moving a category writes one row. Every reader that sorts questions must order by category position first and question position second. The researcher **audits every reader**: `get_questions` (`apps/supabase/supabase/schema/505-question-rpcs.sql`), `supabaseDataProvider` question reads, `@openvaa/data` (`QuestionCategory.questions` already sorts within a category; check `root.questions` and every consumer of a flat question list, such as voter question flow, results and contestant answer pages), the admin list and reorder models (`apps/frontend/src/lib/admin/questions/listModel.ts`, `reorderModel.ts`), export, and dev-seed. It fixes any reader that relied on the flat order. A voter-visible change in question order is a defect.
- **D-12:** Q-13 and Q-14 become trivial and stay as the UI-SPEC says: a new question, or a question moved into another category, gets `lastKeyInCategory + 1`, or `0` if the category is empty. UI-SPEC Q-14's rationale ("245 numbers `sort_order` across the project") is overtaken by D-11. The behaviour, last in the new category, is unchanged.
- **D-13:** A new category (`createQuestionCategory`, which today computes `max + 1`) uses the same utility. The result is the same, but it comes from one source.

### Operator rulings at 246-15's checkpoint (2026-12-15)
- **D-14 — `@openvaa/app-shared` builds as separate modules (option C):** 246-15 measured ~1.7 KB of admin-only code (the whole `orderKeys` utility and 245's question admin schemas) in the voter closure, because `@openvaa/app-shared` ships as one ESM file and Rollup places one module in one chunk (`evidence/246-15-bundle.md`). The leak is fixed at the root by changing the package's build so each source module reaches the bundler as its own module, letting Rollup leave unused modules out of voter chunks. `orderKeys` stays in app-shared: D-06 stands. Constraints: the package stays ESM-only; every consumer (frontend incl. `vite.config.ts` under Node, dev-seed under Node/tsx, `packages/llm`, `packages/argument-condensation`, `packages/question-info`, `apps/docs`, the tests workspace) keeps working; TS-internal relative imports keep no `.js` extension (packages/README.md), so the build, not the source, makes the output Node-resolvable; the turbo build and cache gates, including `packages/dev-seed/tests/turboBuildInputsGate.test.ts`, stay green. Success is measured by 246-15's method: the voter closure no longer carries `orderKeys` (and, if the split allows, 245's admin schemas). If the split cannot be done safely, the plan stops at a checkpoint; it never silently falls back to moving `orderKeys` or to accepting the leak.
- **D-15 — `choiceLabel` on a filled-in translation:** on an answered question, filling in a choice label in a locale where the stored label was empty or missing is **not** a semantic change and asks no confirmation. Changing a stored non-empty label text in any locale, including clearing it, still is `choiceLabel`. This resolves RESEARCH Open Question 3 and amends UI-SPEC D1's `choiceLabel` row; the browser and the server's re-check share `semanticDiff`, so both follow it.
- **D-16 — Save question again replaces (operator ruling on review CR-01, 2026-12-15):** after a version conflict, Save question again writes the form as it stands over the newer version, including fields the other writer changed and this admin did not. This is the behaviour UI-SPEC C1's text promises ("save again to replace it") and matches the category form of phase 245; no per-field merge is made.

### Claude's Discretion
- The exact module and function names, the epsilon, and the re-key spacing (D-05).
- The shape of the replacement RPC's stale-set evidence (D-09).
- Whether the data migration also normalises today's project-wide question keys to per-category keys. It is not required, because per-category sorting of the existing keys already gives the same order.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope and contract
- `.planning/workstreams/admin-content/ROADMAP.md` § Phase 246 — goal and success criteria
- `.planning/workstreams/admin-content/REQUIREMENTS.md` — EDIT-01 … EDIT-06; MANAGE-03 (245's reorder, re-plumbed by D-08 … D-10)
- `.planning/workstreams/admin-content/phases/246-question-editor/246-UI-SPEC.md` — the approved editor contract; Q-13 and Q-14 placement (D-12)
- `.planning/workstreams/admin-content/STATE.md` — the v2.20 ownership table and the migration-number coordination

### Ordering as shipped by 245
- `apps/supabase/supabase/migrations/00036_admin_reorder_questions.sql` — the RPC to replace (D-09); its header states the guarantees to keep
- `apps/supabase/supabase/schema/505-question-rpcs.sql` — `get_questions` ordering and the schema copy of the reorder RPC
- `apps/supabase/supabase/schema/103-questions.sql` — `sort_order integer` on both tables (D-01)
- `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` — `reorderQuestions` (~l.1226), `createQuestionCategory` `max + 1` (~l.1139), the list reads (~l.984)
- `apps/frontend/src/lib/api/adminWriter.ts` — the writer factory (no adapter-agnostic interface today)
- `apps/frontend/src/lib/admin/questions/reorderModel.ts`, `apps/frontend/src/lib/admin/questions/listModel.ts`, `apps/frontend/src/routes/admin/(protected)/questions/+page.svelte` — the reorder UI and payload (unchanged UX, D-08)

### Generic utility home and typed readers
- `packages/app-shared/src/utils/bySortOrderThenId.ts` — the comparator the utility sits beside (D-06)
- `packages/app-shared/src/data/schemas/questionAdmin.schema.ts`, `packages/app-shared/src/data/interchange/questionInterchange.schema.ts`, `packages/app-shared/src/data/interchange/questionInterchangeTable.ts` — integer typings to loosen (D-03)
- `packages/data/src/utils/order.ts`, `packages/data/src/core/dataObject.ts`, `packages/data/src/objects/questions/category/questionCategory.ts` — numeric `order` (works with doubles) and per-category sorting (D-11 audit)
- `packages/README.md` — the canonical package shape for an app-shared addition

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `bySortOrderThenId` (app-shared): the comparator the utility's tests assert against.
- 245's reorder page, drag (`reorderDrag.svelte.ts`) and `toReorderPayload`: unchanged. The diff happens behind the writer.

### Established Patterns
- The RPC refuses everything before its first write, locks rows in id order and refuses a row-count shortfall as 42501. The replacement keeps all of these.
- Only changed rows are written, so unmoved rows keep their version. Fractional keys make this hold for one-row moves too.
- Schema change: edit `apps/supabase/supabase/schema/*.sql`, then add an appended migration, `yarn db:types` and `yarn db:lint:sql`. The migration number is coordinated with v2.20 and Phase 247 (STATE.md).

### Integration Points
- The editor's create and category-change server actions call the key utility for "last in category".
- Phase 247 (parallel wave D) also extends `SupabaseAdminWriter` and may write `sort_order` on import. The plans name which methods each phase owns, and 247 reuses the D-06 utility.

</code_context>

<specifics>
## Specific Ideas

- The operator's stated goal: "so that we need not write all rows to move one." The success test is that **moving one question or one category writes exactly one row** (barring D-05 exhaustion). An E2E or pgTAP assertion should check this by version or row count.
- Operator placement ruling: the utility lives in a generic, adapter-agnostic place, not in the Supabase adapter. App-shared utils was chosen over `@openvaa/core` and over a frontend-only module.

</specifics>

<deferred>
## Deferred Ideas

- Fractional keys for other ordered tables (elections, constituencies, entities, nominations): no admin ordering UI writes them yet.
- Phase 247 import and dev-seed adopting the D-06 utility for `sort_order`: a reuse note for 247's planner.

</deferred>

---

*Phase: 246-question-editor*
*Context gathered: 2026-12-14*
