# Phase 243: Question Integrity Guards - Research

**Researched:** 2026-12-13
**Domain:** Supabase/PostgreSQL triggers and one admin read RPC on `questions` / `question_categories` (tenancy, stored-answer protection, answer counts, optimistic concurrency)
**Confidence:** HIGH on repo facts (read on `feat/admin-content-editing` at `93c603b16`, local DB at `00027`); HIGH on the trigger mechanics that were measured on the local Postgres in a rolled-back transaction; MEDIUM on the items in the Assumptions Log

<user_constraints>
## User Constraints

There is no `243-CONTEXT.md` (the phase directory was empty). The locked inputs are the roadmap's operator rulings (D1–D7, 2026-12-12), its standing rules, Wave B's constraints and Phase 243's four success criteria (`ROADMAP.md`). Copied here as they bind this phase:

### Locked Decisions
- **D3 audit:** question and category edits are not audited in v2.21. No change touches `admin_audit_log`.
- **D7:** no rolled-back database dry run; the import commit is one all-or-nothing `bulk_import` transaction (Phase 247). This phase adds no import RPC.
- **Standing rules:** the cardinal E2E rule (no failing, no "did not run", void runs are not evidence, no flaky exemption); targeted per-project runs inside the phase, **one complete full-suite run at the phase's end** judged against the last full run with summed deltas. A guard counts once it has been seen failing (negative control). A schema change is one appended, numbered migration with `yarn db:types`, `yarn db:lint:sql`, the `migrations.manifest.json` entry and pgTAP tests for each new refusal; **at most one migration per phase, written late**. Admin writes go through `requireAdminAction`, zod from `@openvaa/app-shared` and `SupabaseAdminWriter` on the admin's own session, never the service role; **the database's triggers and RLS decide**. Comment hygiene applies to every touched file.
- **Wave B:** runs beside 241 (frontend only, `lib/admin/components/**`) and 244 (interchange format; appends a migration and edits `bulk_import`). 243 and 244 take migration numbers at merge, 243 first: **243 plans `00028`, 244 `00029`**.
- **Research flag (ROADMAP):** "version guard on `version` or `updated_at`; confirm the cross-project category reference by pgTAP first."

### Claude's Discretion
- The shape of each guard (trigger vs constraint vs RPC), the refusal codes, the answer-count RPC's signature and gate, the plan split.

### Deferred Ideas (OUT OF SCOPE)
- Question/category audit trail (D3), `p_include_drafts` for LLM jobs, editable external ids, partial import, the import RPC/dry run, any UI (list counts are Phase 245, editor conflict UX Phase 246, import Phase 247).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| MODEL-05 | A question cannot name a category of another project; tightening a multiple-choice question's selection bounds is refused when stored answers would break them, as for ranking | Gap 1 **measured**: an `INSERT` of a project-A question with a project-B `category_id` is accepted today (rolled-back psql run). Fix: `validate_question_category_project` trigger (DEFINER, 23514), plus a category-side `project_id` move guard. By external id, `resolve_external_ref` already scopes the lookup to the item's project, so the pgTAP pins the existing "External reference not found" refusal. Gap 2: `validate_question_type_change` re-checks bounds only for `preferenceOrder`, **and `validate_answer_value` checks no selection count for `multipleChoiceCategorical` at all**, so adding MCC to the trigger's condition alone refuses nothing; an explicit count check is needed (§ Pattern 2) |
| MODEL-06 | An admin sees each question's candidate and party answer counts; a save that would overwrite another admin's newer edit is refused as a conflict | `admin_question_answer_counts(p_project_id)` SECURITY INVOKER, gated by `project.edit_questions` (every holder also holds `project.read_entities`, matrix in `rls-policy-map.md`). Version guard: an `enforce_row_version` BEFORE UPDATE OF `updated_at` trigger on both tables, OV007 on a stale version — **measured** semantics in § Pattern 3 |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Run `openvaa-stack-up` before any `yarn db:*` / E2E (cloud env). **The stack is shared with the parallel Wave B session(s)** (one was active at research time): take `flock -o /tmp/claude-0/openvaa-stack.lock …` around `yarn db:reset`, full pgTAP and E2E runs, as 242 did.
- E2E Hard Rule (cardinal); targeted `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>` runs per plan; one full run at phase end. `E2E_SLOW_HOST=1` is set environment-wide.
- After a schema change: `yarn db:types` (commit `packages/supabase-types/src/database.ts`), `yarn db:lint:sql` (lints the **applied** DB: plpgsql_check with `--fail-on warning` + `lint-schema.mjs`).
- Schema lives in `apps/supabase/supabase/schema/`; every change also needs an appended migration (bodies copied from formatted `schema/`; `yarn check:schema-equivalence` compares bodies verbatim), a `migrations.manifest.json` line, `yarn assert:migrations-frozen`.
- Commits with DB changes carry `[db]`; `[package]` when `packages/` change.
- Comment hygiene: no history, no `.planning` refs, no `D-NN`, no reviewer notes in code comments.
- Checklist (Supabase): definer functions `search_path = ''` and schema-qualified calls; trigger names `validate_{thing}` / `enforce_{constraint}` / `set_updated_at`; pgTAP `BEGIN`/`ROLLBACK`, `create_test_data()`, `throws_ok` for expected errors.
- Database skill: refusals the app tells apart carry class-`OV` SQLSTATEs, matched on the code alone, asserted with `throws_ok(…, 'OVnnn', …)`; "a new refusal the app must recognise takes the next code". A DEFINER trigger function in `public` must REVOKE EXECUTE from PUBLIC, anon, authenticated (`60-function-hardening.test.sql` FH census). A new DEFINER function in `public` callable by an API role reddens `07-rpc-security` § 8c censuses (avoid by using INVOKER).

## Summary

Four database changes, one migration (`00028_question_integrity_guards.sql`), one pgTAP file (`79-question-integrity-guards.test.sql`), no frontend change, no new package.

1. **Cross-project category (MODEL-05a).** Confirmed by measurement: Postgres accepts a question whose `category_id` names another project's category, because the FK is on `id` alone. The codebase decides tenancy of a foreign key by trigger (`validate_nomination`'s "Tenancy" block: SECURITY DEFINER, `check_violation`/23514, constant message naming both ids, EXECUTE revoked from the API roles). Mirror it: `validate_question_category_project` on `questions` (`BEFORE INSERT OR UPDATE OF category_id, project_id`) and on `question_categories` (`BEFORE UPDATE OF project_id`, refusing a move while the category holds a question of another project). `bulk_import` by external id is already safe (`resolve_external_ref` looks only in the item's project); its bare-UUID path is what the trigger catches.
2. **Multiple-choice bounds (MODEL-05b).** The ranking guard works because `validate_answer_value` enforces ranking bounds on every answer write, so "re-validate every stored answer" equals "refuse what would newly break". Multiple-choice answers carry **no** count check at write, and stored data already violates bounds: **16 of 327** stored answers to the default template's MCC question (`seed_q_025`, min 2 / max 3) lie outside them (local DB, measured; dev-seed's emitters ignore MCC bounds). So: do **not** add MCC bounds to `validate_answer_value` (it would break `db:seed --template default` and change the answer-write contract); instead, in `validate_question_type_change`, refuse an edit only when a stored answer **fits the old effective bounds and not the new ones** (the data model's rule, `getEffectiveSelectionBounds` with MCC defaults). That refuses every tightening that breaks an answer and allows every loosening, including on rows that already hold out-of-bounds answers.
3. **Answer counts (MODEL-06a).** `public.admin_question_answer_counts(p_project_id uuid) RETURNS TABLE (question_id uuid, candidate_count integer, organization_count integer)`, `LANGUAGE sql STABLE SECURITY INVOKER`, gated in its `WHERE` by `user_can('project', p_project_id, 'project.edit_questions')` (no rows otherwise, never a raise — the `admin_get_entity_user_data` precedent), one row per question including drafts, counting rows whose `answers` holds the question's key (what a delete strips and a type change re-validates). INVOKER is correct because every `edit_questions` holder also holds `read_entities`, which is the first disjunct of the entity read policies.
4. **Version guard (MODEL-06b).** Use `updated_at`, not a new `version` column. A trigger `enforce_row_version` (`BEFORE UPDATE OF updated_at`, on both tables, function `public.enforce_row_version()`) refuses an UPDATE whose SET list names `updated_at` with a value other than the stored one, with **OV007** (the existing "row changed since it was read" code that `SupabaseAdminWriter`'s `ADMIN_RPC_CODES.changed` already maps). Writers that do not name `updated_at` (`bulk_import`, which skips the column; `merge_question_custom_data`; dev-seed; the future reorder RPC) are untouched. Measured: the trigger name must sort **before** `set_updated_at` or every versioned write is refused.

**Primary recommendation:** two plans. **243-01** (wave 1): red pgTAP `79` first (every assertion red at `00027`, none aborting), then one `[db] [package]` commit with the four schema edits, migration `00028`, manifest, `db:types`, `RPC-NULLABILITY.md` section, gates and negative controls, then targeted E2E. **243-02** (wave 2): database-skill listings, the v2.20 / v2.18 migration-number and refusal-code re-check, and the phase's full E2E run (expected 1028, delta 0, against `242-full`).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Question ↔ category tenancy | Database trigger (`103-questions.sql`) | — | Every writer (PostgREST, `bulk_import` UUID path, service role) passes through it; `resolve_external_ref` already scopes external ids |
| MCC bound tightening refusal | Database trigger (`105-answers.sql` `validate_question_type_change`) | `011-validation-functions.sql` helper | The trigger already owns "an edit that would invalidate stored answers" |
| Answer counts | Database RPC (`505-question-rpcs.sql`) | Admin writer method (Phase 245) | Aggregation over every entity row must not ship answers to the browser; RLS + `user_can` gate |
| Conflict refusal | Database trigger on `updated_at` | Writer sends the read version (Phase 245/246) | "Triggers and RLS decide"; one rule for PostgREST updates and any future RPC |
| Localised messages for OV007 / OV012 | Frontend (Phase 246) | — | Code-only mapping; nothing user-facing in this phase |

## Standard Stack

No new library. PostgreSQL (Supabase local stack, PG image in use), pgTAP via `supabase test db`, plpgsql_check via `supabase db lint`, the repo's own gates (`check-schema-equivalence.sh`, `assert-migrations-frozen.mjs`, `assert-rpc-return-nullability.mjs`, `lint-schema.mjs`).

## Package Legitimacy Audit

No external package is installed by this phase; nothing to audit. **Packages removed:** none. **Flagged:** none.

## Current State (measured)

| Fact | Evidence |
|---|---|
| `questions.category_id uuid NOT NULL REFERENCES public.question_categories (id)` — no project check anywhere | `schema/103-questions.sql:73`; rolled-back psql `INSERT` of a project-A question with a new project-B category returned `cross-project question ACCEPTED` |
| `resolve_external_ref({"external_id": x}, 'question_categories', p)` runs `SELECT id … WHERE project_id = $1 AND external_id = $2`; a bare string is cast to uuid unchecked | `schema/501-bulk-operations.sql:23-66` |
| `bulk_import` skips `id, created_at, updated_at, project_id, entity_type` keys; ON CONFLICT DO UPDATE never sets `updated_at` or `project_id` | `501-bulk-operations.sql:105-107, 164-199` |
| dev-seed and every template send `category: { external_id }` | `packages/dev-seed/src/generators/QuestionsGenerator.ts`, `templates/*.ts` |
| `validate_question_type_change` acts on type or choices change, or bounds change **for `preferenceOrder` only**; re-validates every candidate and organization answer with `validate_answer_value`; raises `Cannot change question % type, choices or bounds: existing answer for <candidate|organization> % would be invalid: %` with no SQLSTATE (P0001) | `schema/105-answers.sql:116-171` |
| `validate_answer_value` `multipleChoiceCategorical` branch: array of valid choice ids only — **no min/max count** | `schema/011-validation-functions.sql:219-231` |
| MCC bounds themselves are validated (`min ≥ 0`, `max ≥ 1`, `min ≤ max`, no ceiling at choice count) on insert, type change and bound change | `schema/103-questions.sql:184-219` |
| Data model effective MCC bounds: a set `minSelections` < 1 counts as 1; neither set → `[1, n]`; else `[min(min ?? 1, n), min(max ?? n, n)]`; an answer is answered when its distinct count lies within | `packages/data/src/objects/questions/variants/multipleChoiceCategoricalQuestion.ts`, `base/multipleChoiceQuestion.ts` (`getEffectiveSelectionBounds`, `isSelectionCountWithinBounds`) |
| Stored MCC answers already out of bounds: 16 / 327 on `seed_q_025` (min 2, max 3, 4 choices) in the default project | read-only psql aggregate on the local DB |
| Triggers on `questions`: `cascade_question_delete_to_answers`, `cleanup_image_on_update`, `cleanup_storage_on_delete`, `enforce_external_id_immutability`, `set_updated_at`, `validate_entity_type_list`, `validate_question_choices_before_insert_or_update`, `validate_question_type_change_trigger`; on `question_categories`: the first five minus the cascade | `pg_trigger` on the local DB |
| `update_updated_at()` sets `NEW.updated_at = now()` (transaction start time) | `schema/010-utility-functions.sql:9-16` |
| No code sets `updated_at` on questions/categories explicitly; `merge_question_custom_data` (INVOKER) updates `custom_data` only | `grep` over `schema/`, `504-admin-rpcs.sql` |
| No column grants on the two tables (table-level UPDATE under RLS `project.edit_questions`) | `schema/303-column-grants.sql` covers entities only |
| Refusal codes: `OV001`–`OV011` taken (OV011 by 242). `origin/feat/voter-production-readiness` (`b2dbd66c7`, = remote head) ends at `00026`, codes `OV001`–`OV010`, pgTAP ends at `77`. `origin/feat/v2.18-contestant-production` local ref `3a1a776fc` ends at `00027_contestant_production_review.sql` (remote head has moved to `fffb45739`; re-check before close) | `git ls-tree` / `git grep` on the refs |
| Matrix: `project.edit_questions` and `project.read_entities` are held by exactly the same four roles (Root, Account, ProjAdmin, ProjEditor); `authenticated_select_candidates`' first disjunct is `user_can(… 'project.read_entities')` | `.claude/skills/database/rls-policy-map.md` lines 147–170, 383 |
| `ADMIN_RPC_CODES.changed = 'OV007'` in the admin writer; `REFUSAL_CODES.entityChanged = 'OV007'` in the data writer | `supabaseAdminWriter.ts:100-112`, `supabaseDataWriter.ts:189-196` |
| pgTAP: last file `78-question-drafts.test.sql`; fixtures include `project_b` / `question_category_b` (`dddddddd-dddd-dddd-dddd-000000000014`) | `tests/database/00-helpers.test.sql` |
| Last full E2E run on record: `tests/e2e-runs/242-full`, 1028/1028 | `STATE.md` |

## Architecture Patterns

### System Architecture Diagram

```
 Admin session (PostgREST, own JWT)          bulk_import (INVOKER)          dev-seed / service role
   | UPDATE questions SET …, updated_at=V        | upsert by external_id          | bulk_import only
   | SELECT admin_question_answer_counts(p)      | category:{external_id} ─► resolve_external_ref (project-scoped)
   v                                             v                                 | category:"<uuid>" ─► cast, unchecked
 RLS write policy (project.edit_questions) ◄─────┴─────────────────────────────────┘
   |
   v  BEFORE row triggers, alphabetical:
   cleanup_image_on_update → enforce_external_id_immutability → enforce_row_version [NEW: OV007 if V ≠ stored]
   → set_updated_at (NEW.updated_at = now()) → validate_entity_type_list
   → validate_question_category_project [NEW: 23514 if category ∉ project]
   → validate_question_choices_… (bounds well-formed) → validate_question_type_change_trigger
        [CHANGED: + MCC count: refuse OV012 if an answer fits old bounds and not new; ranking/type/choices refusals also OV012]
   |
   v  row written; PostgREST answers `updated_at` (the new version) or error.code (OV007 / OV012 / 23514)

 admin_question_answer_counts(p) ─► WHERE user_can(project, p, edit_questions)
   ─► questions of p (drafts visible to the editor) LEFT JOIN key counts from candidates / organizations (read under read_entities)
   ─► (question_id, candidate_count, organization_count)
```

### Files the phase touches

```
apps/supabase/supabase/
├── schema/011-validation-functions.sql   # + public.multiple_choice_selection_fits(...) (IMMUTABLE helper)  [optional, see Pattern 2]
├── schema/103-questions.sql              # + validate_question_category_project() + 2 triggers; + enforce_row_version() + 2 triggers
├── schema/105-answers.sql                # validate_question_type_change: MCC branch, OV012 on its refusals, header comment
├── schema/505-question-rpcs.sql          # + admin_question_answer_counts(uuid); header function list
├── migrations/00028_question_integrity_guards.sql   # new, WHAT IT ADDS / CHANGES / LEAVES
├── migrations.manifest.json              # + line
└── tests/database/79-question-integrity-guards.test.sql   # new, prefix `GUARD: `, ids eeeeeeee-eeee-eeee-eeee-0000000079NN
packages/supabase-types/src/database.ts   # yarn db:types (new RPC, new helper if in public)
packages/supabase-types/RPC-NULLABILITY.md # node scripts/assert-rpc-return-nullability.mjs --write + hand disposition rows (3 columns, 0 overridden)
.claude/skills/database/{SKILL.md,schema-reference.md,rls-policy-map.md}   # plan 243-02
```

No change to: `501-bulk-operations.sql` (Phase 244 owns it this wave), dev-seed `permittedKeys` (no column added), `302-rls.sql` (no policy change → `lint-schema.mjs` 9001 unaffected), frontend.

### Pattern 1: Tenancy trigger (mirror `validate_nomination`'s "Tenancy" block)

**What:** `public.validate_question_category_project() RETURNS trigger SECURITY DEFINER SET search_path = ''`, two arms by `TG_TABLE_NAME`:
- on `questions`: `IF NOT EXISTS (SELECT 1 FROM public.question_categories c WHERE c.id = NEW.category_id AND c.project_id = NEW.project_id) THEN RAISE EXCEPTION 'Question category % does not belong to the question''s project %', NEW.category_id, NEW.project_id USING ERRCODE = 'check_violation';`
- on `question_categories`: when `NEW.project_id IS DISTINCT FROM OLD.project_id` and `EXISTS (SELECT 1 FROM public.questions q WHERE q.category_id = NEW.id AND q.project_id <> NEW.project_id)` → same code, message naming the category and project.

Triggers: `CREATE TRIGGER validate_question_category_project BEFORE INSERT OR UPDATE OF category_id, project_id ON public.questions …` and `… BEFORE UPDATE OF project_id ON public.question_categories …`. Then `REVOKE EXECUTE ON FUNCTION public.validate_question_category_project () FROM PUBLIC, anon, authenticated;` (FH census; precedent `104-nominations.sql:99-105`).

**Why DEFINER:** the lookup must not depend on the writer's row-level security (a caller without `edit_questions` would otherwise read "does not belong" for a category it merely cannot see; same reason as `validate_nomination`). One splittable alternative: two functions, one per table, if the planner prefers no `TG_TABLE_NAME` switch.

**Why 23514, not an OV code:** the editor (246) only offers the project's own categories and the import (247) accepts only external ids, so this refusal is tampering or a bug, never a message an admin must read. Use the standard SQLSTATE as the nomination tenancy rule does.

**Not chosen:** a composite FK `(category_id, project_id) REFERENCES question_categories (id, project_id)` with a new `UNIQUE (id, project_id)`. Declarative and two-directional, but no precedent in this schema, it validates existing rows at migration time (a deployment with one corrupt row fails to migrate), needs a new composite index or the 0001 unindexed-FK warning, and its 23503 collides with the category-delete 23503 that Phase 245 maps to "category still holds questions".

### Pattern 2: "Newly broken" multiple-choice bounds re-check

**What:** in `validate_question_type_change`:
1. Extend the early-return condition so a `multipleChoiceCategorical` bound change also proceeds: `AND (NEW.type NOT IN ('preferenceOrder', 'multipleChoiceCategorical') OR (bounds unchanged))`.
2. Inside each of the two existing loops, after `PERFORM public.validate_answer_value(...)` and **inside the same `BEGIN … EXCEPTION WHEN OTHERS` block** (so the existing prefix naming the entity is reused), when `NEW.type = 'multipleChoiceCategorical'`: compute the answer's distinct selected count; if it does not fit the NEW effective bounds and (`OLD.type IS DISTINCT FROM 'multipleChoiceCategorical'` OR it fits the OLD effective bounds) raise `Multiple-choice answer selects fewer choices than the question requires` / `… more choices than the question allows` (mirroring the ranking wording).
3. Give both outer `RAISE EXCEPTION 'Cannot change question % …'` a `USING ERRCODE = 'OV012'` so Phase 246 can recognise every "stored answers would break" refusal by code (EDIT-05: the UI shows a localised message and never the raw text, which names an entity UUID).

**Effective bounds (must equal the data model):** with `n` = number of choices, `mn`/`mx` = the bound only when `jsonb_typeof = 'number'`:
`min = LEAST(GREATEST(COALESCE(mn, 1), 1), n)`, `max = LEAST(COALESCE(mx, n), n)`; count = `count(DISTINCT e)` over the answer array; a null/absent value or an empty array is unanswered and never "newly broken" (it fits neither bound set). Legacy invalid bounds (`maxSelections: 0`) give `max = 0`, so nothing fits the old bounds and fixing them is never refused — this keeps `76`'s last assertions green.

**Helper:** put the fit test in `011-validation-functions.sql` as `public.multiple_choice_selection_fits(p_value jsonb, p_choices jsonb, p_custom_data jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = ''` (it is evaluated for OLD and NEW; `011` is applied before `private` exists, as `nomination_shape_rule` notes). It is INVOKER, so no definer census changes; it appears in generated types (harmless). Inlining in the trigger is acceptable if the planner prefers no new public function.

**Scope rule:** the check also runs on a choices change (the count ceiling clamps to the new choice count) and on a type change into MCC (old-fit treated as true).

**Not chosen:** enforcing MCC bounds in `validate_answer_value` (exact mirror of ranking). Measured: 16 seeded answers in the default project are out of bounds; dev-seed's `pickMultipleChoiceIds` and the latent `mapMultiCategorical` ignore bounds, so `yarn db:seed --template default` and possibly E2E seeds would start failing, and every answer writer's contract would change. That is a separate decision (see Open Questions).

### Pattern 3: Version guard on `updated_at` (measured)

**What:** `public.enforce_row_version() RETURNS trigger SET search_path = ''` (INVOKER, reads only OLD/NEW):

```sql
IF NEW.updated_at IS NULL THEN
  RAISE EXCEPTION '%: the version is required', TG_TABLE_NAME USING ERRCODE = '22023';
END IF;
IF NEW.updated_at IS DISTINCT FROM OLD.updated_at THEN
  RAISE EXCEPTION '%: the row has changed since it was read', TG_TABLE_NAME USING ERRCODE = 'OV007';
END IF;
RETURN NEW;
```

with `CREATE TRIGGER enforce_row_version BEFORE UPDATE OF updated_at ON public.questions …` and the same on `public.question_categories`.

**Measured on the local Postgres (temp table, rolled back), with `set_updated_at` present:**

| Case | Result |
|---|---|
| UPDATE not naming `updated_at` | written, version bumped (the guard does not fire: `UPDATE OF` follows the SET list) |
| UPDATE naming the current version | written |
| UPDATE naming a stale version | refused `OV007` |
| Version round-tripped as the JSON text `2026-12-13T08:24:12.498542+00:00` | written (exact) |
| Version truncated to milliseconds (`…12.499Z`, what `new Date(v).toISOString()` yields) | **refused `OV007`** — false conflict |
| `INSERT … ON CONFLICT DO UPDATE` not naming `updated_at` | written |
| Same guard under a trigger name sorting **after** `set_updated_at` (`zz_…`) | the current-version write is **refused** (bump ran first) |

Trigger name `enforce_row_version` sorts after `enforce_external_id_immutability` and before `set_updated_at` (alphabetical firing order, confirmed by the last row).

**How a writer uses it (Phase 245/246, not this phase):**

```ts
// The version is the exact `updated_at` string the read returned; never pass it through Date.
const { data, error } = await this.supabase
  .from('questions')
  .update({ ...changes, updated_at: expectedVersion })
  .eq('id', id)
  .eq('project_id', projectId)
  .select('updated_at')
  .single();
// error?.code === 'OV007' → { type: 'changed' }; data.updated_at → the next version
```

**Why `updated_at` and not a `version` column:** the codebase's version is `updated_at` everywhere (`upsert_answers`, `update_entity_properties`, `admin_update_entity`, `set_entity_nominations`; OV007/OV003); a new column would need `permittedKeys`, column-order equivalence care and a bump trigger for the same information.

**Why a trigger and not `.eq('updated_at', v)` alone:** the filter form writes nothing on a stale version and reports zero rows, which the writer cannot tell from "forbidden" or "not found" without a second read, and nothing in the database refuses a writer that forgets the filter. The trigger gives a distinct code, is pgTAP-testable now, and covers any future RPC. **Not chosen:** an `admin_update_question(p_id, p_changes, p_expected_version)` RPC like `admin_update_entity` — it would re-state a whitelist and shape checks for ~20 columns the triggers already validate, and belongs to the editor phase if ever wanted.

**OV007 reuse:** same meaning ("the row has changed since it was read"), same frontend mapping (`changed`). The skill text that calls OV007 "the entity row changed" is widened in 243-02.

### Pattern 4: Answer-count RPC

```sql
CREATE OR REPLACE FUNCTION public.admin_question_answer_counts (p_project_id uuid)
RETURNS TABLE (question_id uuid, candidate_count integer, organization_count integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  WITH answered AS (
    SELECT k AS question_key, true AS is_candidate
    FROM public.candidates c, jsonb_object_keys(c.answers) AS k
    WHERE c.project_id = p_project_id AND jsonb_typeof(c.answers) = 'object'
    UNION ALL
    SELECT k, false
    FROM public.organizations o, jsonb_object_keys(o.answers) AS k
    WHERE o.project_id = p_project_id AND jsonb_typeof(o.answers) = 'object'
  )
  SELECT q.id,
         (count(a.question_key) FILTER (WHERE a.is_candidate))::integer,
         (count(a.question_key) FILTER (WHERE NOT a.is_candidate))::integer
  FROM public.questions q
  LEFT JOIN answered a ON a.question_key = q.id::text
  WHERE q.project_id = p_project_id
    AND (SELECT COALESCE(public.user_can ('project', p_project_id, 'project.edit_questions'), false))
  GROUP BY q.id;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_question_answer_counts (uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_question_answer_counts (uuid) TO authenticated;
```

(Shape, not final text — the planner writes the formatted body once in `schema/505` and copies it into the migration.) One pass per entity table; counts are `0`, never NULL, so all three output columns are non-null (one `RPC-NULLABILITY.md` section, 0 overridden). "Answered" = the entity holds an answer entry for the question (the key is present; an entry whose value is an empty array or JSON null counts, unlike the data model's `isAnswered`), which is exactly what `cascade_question_delete_to_jsonb_answers` removes and `validate_question_type_change` re-validates (MANAGE-05's "how many answers it removes"). "Parties" = rows of `public.organizations` (only `candidates` and `organizations` carry `answers`). A caller without the permission gets zero rows (no raise), as `admin_get_entity_user_data` does.

### Anti-Patterns to Avoid
- **Naming the version trigger anything sorting after `set_updated_at`** — every versioned write becomes a conflict (measured).
- **Adding MCC to the trigger's bounds condition only** — `validate_answer_value` checks no MCC count, so it refuses nothing and the pgTAP "refusal" assertion stays red.
- **Re-validating all stored MCC answers against the new bounds** — refuses loosening on projects that already hold out-of-bounds answers (the default project does).
- **A DEFINER count RPC in `public`** — reddens the `07` § 8c census; INVOKER is sufficient by the matrix.
- **`RAISE` without `ERRCODE` for a refusal the editor must recognise** — the frontend matches codes only.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Stale-write detection | A client compare-then-write or a per-table RPC | `enforce_row_version` trigger + PostgREST `.update({... updated_at: v})` | Atomic under the row lock; a concurrent second writer re-reads OLD after the first commits |
| Effective selection bounds | A new rule | The data model's `getEffectiveSelectionBounds` rule, transcribed once in SQL with a pgTAP table of cases | The UI's `effectiveMin/MaxSelections` must agree with the refusal |
| Stale version fixtures in pgTAP | Two updates in one transaction | `68-entity-version-guard.test.sql`'s `pg_temp.backdate` (disable `set_updated_at`, set `now() - interval '1 hour'`) | `now()` is constant inside the pgTAP transaction |
| Calling a function that does not exist yet (red run) | Plain `SELECT f(...)` | `to_regprocedure(...)` guards / dynamic SQL in `lives_ok`/`throws_ok` (07, 78 technique) | A raise aborts the file into "Bad plan" instead of N red assertions |

## Runtime State Inventory

Not a rename/refactor phase; one relevant item: **stored data.** Existing rows are not re-checked by new triggers. Before the migration, run read-only: (a) `SELECT q.id FROM questions q JOIN question_categories c ON c.id = q.category_id WHERE c.project_id <> q.project_id` — expected 0 on every stack (record in evidence); (b) the MCC out-of-bounds aggregate (expected non-zero on the default template; it is why Pattern 2 is "newly broken"). Live service config, OS state, secrets, build artifacts: none — verified, the phase adds only SQL and generated types.

## Common Pitfalls

### Pitfall 1: Trigger firing order against `set_updated_at`
BEFORE triggers fire in name order; `set_updated_at` overwrites `NEW.updated_at`. **Avoid:** name `enforce_row_version`; pin in pgTAP that a write carrying the current version lives (it would be refused under a later-sorting name).

### Pitfall 2: Millisecond-truncated versions
`timestamptz` has microseconds; JS `Date` keeps milliseconds. A writer that parses the version into a `Date` produces a conflict on every save (measured). **Avoid:** document in the writer's TSDoc (Phase 245/246) and keep the version as the string the read returned, as `AdminContestantEntity.version` already does.

### Pitfall 3: `now()` is constant inside a pgTAP transaction
Two updates in one test transaction yield the same `updated_at`, so a "stale after another admin's save" case cannot be produced by updating twice. **Avoid:** backdate the fixture row with `set_updated_at` disabled (the `68` helper), read the backdated version, let "admin B" write (version becomes `now()`), then assert admin A's write with the backdated version throws `OV007`.

### Pitfall 4: Red pgTAP aborting instead of failing
At `00027` the RPC does not exist and `OV012` is never raised. **Avoid:** every write in `lives_ok`/`throws_ok`; the RPC called via dynamic SQL inside `throws_ok`/`lives_ok`, or guarded with `to_regprocedure`; existence via `has_function`. Record "Failed N/N, no Bad plan" at `00027`.

### Pitfall 5: The ranking refusals change SQLSTATE
Adding `OV012` to the two outer raises changes P0001 → OV012 for type/choices/ranking refusals too. Measured consumers: only `76-preference-order-questions.test.sql`, which uses `throws_like` on the message — unaffected; no frontend code matches `P0001` or the message.

### Pitfall 6: `76`'s legacy-bounds assertions
`76` stores an MCC question with `maxSelections: 0` (trigger disabled) and asserts that fixing it to `{"maxSelections": 2}` is accepted. It has no answers, and with Pattern 2's rule old-fit is false for every answer anyway — keep it green; run `76` in the plan's quick set.

### Pitfall 7: Cross-project test fixtures
`22`/`11` share `question_a` / `question_category_a`. 79 creates its own rows (`eeeeeeee-…-0000000079NN`) in project A and uses `question_category_b` only as the foreign reference. For the external-id case, give a project-B category an external id that project A lacks and assert `bulk_import` (service role or `admin_a`) throws `External reference not found: external_id "…" in table "question_categories"`; add the same-external-id-in-both-projects case resolving to A's own category (positive control).

### Pitfall 8: Shared local stack with parallel Wave B sessions
244 also resets the database and runs pgTAP/E2E. A `db:reset` mid-run destroys the other session's state. **Avoid:** every `db:reset`, full pgTAP and E2E run under `flock -o /tmp/claude-0/openvaa-stack.lock`; confirm the local DB is at `00027` (`supabase_migrations.schema_migrations`) before the red run — 242 found a foreign `00027` applied once.

### Pitfall 9: Migration-number and code collisions
`00028`, `79`, `OV012` are "next free" for three branches. 244 must take `00029` and, if it adds a refusal code, `OV013`. `origin/feat/v2.18-contestant-production` already holds a `00027`; its remote head moved since the last check. Re-check both refs in 243-02 and record.

### Pitfall 10: Conflicts the admin did not cause
`merge_question_custom_data` (LLM jobs), the future reorder RPC (245) and publish/unpublish bump `updated_at`, so an open editor gets OV007 after a job writes `custom_data` or someone reorders. That is correct (the row changed) but Phase 246's "reload current version" UX must expect it. Record for 246; nothing to build here.

### Pitfall 11: `db:lint:sql` plpgsql_check at `--fail-on warning`
New plpgsql bodies are linted on the applied DB; unused variables or implicit casts warn. Run `yarn db:lint:sql` after the reset and before committing.

## Code Examples

Precedents to copy (shape, not text):
- Tenancy check in a definer trigger: `schema/011-validation-functions.sql:385-397` (`validate_nomination`), its REVOKE at `schema/104-nominations.sql:99-105`.
- Version refusal wording and code: `schema/507-admin-contestant-rpcs.sql:250-253` (`'admin_update_entity: the entity has changed since it was read' USING ERRCODE = 'OV007'`).
- INVOKER admin read gated by `user_can`, no row otherwise: `schema/503-entity-rpcs.sql:650-700` (`admin_get_entity_user_data`).
- pgTAP stale-version technique: `tests/database/68-entity-version-guard.test.sql:28-48` (`pg_temp.backdate`, `versions` temp table granted to `authenticated`).
- pgTAP ranking tightening refusals: `tests/database/76-preference-order-questions.test.sql:560-600` (`throws_like '%candidate%would be invalid: …'`); 79 uses `throws_ok(…, 'OV012', <exact message>)` where the message is constant, or `throws_like` plus a separate SQLSTATE check where the message carries ids.
- Migration banner: `migrations/00027_question_drafts.sql` (WHAT IT ADDS / CHANGES / LEAVES).

## State of the Art

| Old | Current (after this phase) | Impact |
|---|---|---|
| Category FK checks existence only | Existence + same project, every writer | Import by UUID and direct writes cannot cross tenants |
| MCC bounds re-checked against nothing | Tightening that breaks a stored answer refused (OV012) | Editor (246) can explain refusals by code |
| No question version check | `updated_at` asserted when named (OV007) | Editor/list writes become conflict-safe once 245/246 send it |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Under READ COMMITTED, a second concurrent UPDATE waiting on the row lock re-evaluates against the committed row, so its BEFORE trigger sees the first writer's `updated_at` as OLD and refuses OV007 [ASSUMED — PostgreSQL EvalPlanQual behaviour; not measured, pgTAP cannot show concurrency] | Pattern 3 | Two simultaneous saves could both land; mitigated by measuring once with two psql sessions on a scratch table in 243-01 |
| A2 | PostgREST returns the trigger's SQLSTATE as `error.code` for a direct table `.update()` as it does for RPCs [ASSUMED for tables; VERIFIED in-codebase for RPCs via `ADMIN_RPC_CODES`] | Pattern 3 | 246's mapping would need the message; check with one curl/supabase-js call in 245 |
| A3 | A pg_net request queued by `cleanup_image_on_update` (fires before the guards) is rolled back with the refused UPDATE [ASSUMED] | Diagram | An image-changing stale write could delete the old file; low (image edits are rare and the editor sends the image with the version) |
| A4 | "Answered" means the key is present in `answers` (not "value non-null") [ASSUMED, reasoned from delete/type-change semantics] | Pattern 4 | Counts slightly higher than "non-empty" answers; operator may want a value-non-null count |
| A5 | "Parties" = all `organizations` rows (alliances/factions carry no answers) [VERIFIED schema; wording ASSUMED] | Pattern 4 | UI wording only |
| A6 | "Would break" = fits old effective bounds and not new ones [ASSUMED interpretation, chosen on measured data] | Pattern 2 | If the operator wants strict re-validation, loosening on projects with legacy out-of-bounds answers is refused |
| A7 | Reusing OV007 for question/category conflicts and taking OV012 for "stored answers would break" [ASSUMED design choice] | Patterns 2–3 | Code renumbering at merge if v2.20/v2.18 take OV012 first |

## Open Questions (RESOLVED)

1. **Should multiple-choice answers be bound-checked on write too (exact ranking mirror)?**
   - Known: today nothing refuses an out-of-bounds MCC answer; 16 seeded answers violate; the Contestant App gates Save on `isAnswered`, so its own writes are in bounds.
   - Unclear: whether the operator wants `bulk_import`/dev-seed held to the bounds.
   - Recommendation: out of scope for 243 (changes the answer-write contract and needs dev-seed emitter fixes); record as a follow-up todo. Pattern 2 satisfies MODEL-05 as written.
   - RESOLVED: out of scope for 243; `validate_answer_value`'s `multipleChoiceCategorical` branch stays unchanged (243-01 decision), and 243-02 Task 1 records the answer-write bound check as the pending todo `.planning/todos/pending/2026-12-13-multiple-choice-answer-bounds-at-write.md` for the operator.
2. **Category-side move guard:** recommended (cheap, symmetric) but not strictly in the success criteria; the planner may drop it if it prefers the minimal trigger, recording that `project_id` moves of categories stay unguarded.
   - RESOLVED: in scope. 243-01 implements it as the `question_categories` arm of `validate_question_category_project` (`BEFORE UPDATE OF project_id`, 23514), with a pgTAP cell in 79.
3. **Plan split:** one schema plan is natural because there is one migration; if the planner splits tests per criterion, all of them still land in one `[db]` commit with `00028`.
   - RESOLVED: two plans. 243-01 holds the whole database change (red pgTAP 79, then schema, migration `00028`, types and nullability in one `[db] [package]` commit, then targeted E2E); 243-02 holds the skill listings, the todo, the number re-check and the phase's full E2E run.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker + local Supabase | pgTAP, `db:reset`, `db:types`, `db:lint:sql`, equivalence, E2E | ✓ running at research time (`supabase_db_openvaa-local` healthy, DB at `00027`) — possibly started by a parallel session | Docker 29.9.3 | `openvaa-stack-up` if down |
| `psql` | read-only checks, scratch experiments | ✓ | 16 client | — |
| Node | gates, `db:types` | ✓ | v24.21.0 | — |
| `supabase` CLI | `test db`, `db lint` | ✓ `/usr/local/bin/supabase` | — | — |
| Stack lock | serialising with Wave B sessions | ✓ `/tmp/claude-0/openvaa-stack.lock` exists | — | — |

No missing dependency.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | pgTAP via `supabase test db` (database); Playwright through `tests/scripts/e2e-run.sh` (E2E); repo gates (node scripts) |
| Config file | `apps/supabase/supabase/tests/database/00-helpers.test.sql` (fixtures); `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/supabase test:db supabase/tests/database/00-helpers.test.sql supabase/tests/database/79-question-integrity-guards.test.sql supabase/tests/database/76-preference-order-questions.test.sql` |
| Full suite command | `flock -o /tmp/claude-0/openvaa-stack.lock yarn workspace @openvaa/supabase test:db` (fresh reset); `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/243-full --no-db-reset --no-watch` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| MODEL-05 | Direct INSERT and UPDATE (`category_id`, `project_id`) of a project-A question naming project B's category refused 23514, as `admin_a` and as service role; same-project write lives | pgTAP | quick run | ❌ Wave 0 (79) |
| MODEL-05 | `bulk_import` with `category: "<B uuid>"` refused 23514; with `category: {external_id: <B-only ext id>}` refused "External reference not found"; same ext id in both projects resolves to A's | pgTAP | quick run | ❌ Wave 0 |
| MODEL-05 | Category `project_id` move while holding questions refused | pgTAP | quick run | ❌ Wave 0 |
| MODEL-05 | MCC: tightening `maxSelections` / raising `minSelections` past a stored candidate's and an organization's answer refused `OV012`; loosening lives; tightening with only out-of-old-bounds answers lives; empty-array answer never refuses; choices removal clamping covered; ranking refusals now `OV012` | pgTAP | quick run (+ `76` stays green) | ❌ Wave 0 |
| MODEL-05 | Effective-bounds table (neither set, min 0, min > n, max > n, only min, only max) agrees with `getEffectiveSelectionBounds` | pgTAP on the helper | quick run | ❌ Wave 0 |
| MODEL-06 | `admin_question_answer_counts` as `admin_a` and a project editor: exact candidate/organization counts per question, drafts included, 0 rows of zeros where unanswered; as anon (no EXECUTE), candidate_a and admin_b: no rows | pgTAP | quick run | ❌ Wave 0 |
| MODEL-06 | Question and category UPDATE with stale `updated_at` → `OV007`; with current → lives and returns a newer version; without `updated_at` → lives; NULL → `22023`; `bulk_import` re-upsert unaffected; `merge_question_custom_data` unaffected | pgTAP | quick run | ❌ Wave 0 |
| structural | Definer trigger function revoked from PUBLIC/anon/authenticated | pgTAP `60-function-hardening` (existing census) | full pgTAP | ✅ |
| structural | Migration equals schema; manifest; types; nullability; lint | gates | `yarn check:schema-equivalence`, `yarn assert:migrations-frozen`, `yarn db:types` (clean diff after commit), `node scripts/assert-rpc-return-nullability.mjs`, `yarn db:lint:sql`, `yarn assert:comment-hygiene` | ✅ |
| regression | Seeding through `bulk_import`, MCC answering in the Contestant App, voter journey | E2E targeted | `e2e-run.sh … --project voter-journey`, `--project contestant-journey`, `--project perm-candidate-editing` | ✅ existing |
| phase gate | Full suite 1028/1028 (delta 0 vs `242-full`) | E2E full | `tests/e2e-runs/243-full` | ✅ |

### Negative controls (each seen failing, applied with psql to the local DB, then restored)
- Drop the `validate_question_category_project` trigger on `questions` → the cross-project cells go red.
- Revert the MCC arm (bounds condition back to ranking-only) → the MCC refusal cells red.
- Replace the newly-broken rule with "fits new bounds" → the "tightening with only out-of-old-bounds answers lives" cell red.
- Rename the version trigger to `zz_enforce_row_version` → the "current version lives" cell red; drop it → the stale cells red.
- Remove the `user_can` term from the RPC → the `admin_b` / candidate "no rows" cells red.
- Equivalence control: one-space change in a copied body → `check:schema-equivalence` DIFFERENT.

### Sampling Rate
- **Per task commit:** the quick run.
- **Per plan:** full pgTAP on a freshly reset DB (under the lock) + the gates + targeted E2E (voter-journey, contestant-journey, perm-candidate-editing), each green, deltas 0 against `242-full`.
- **Phase gate:** `243-full` green, total 1028 (no spec added), judged project by project and title by title against `242-full`.

### Wave 0 Gaps
- [ ] `apps/supabase/supabase/tests/database/79-question-integrity-guards.test.sql` — all MODEL-05/06 database contracts, red at `00027` without "Bad plan".

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V4 Access Control | yes | Tenancy trigger on the category reference; count RPC gated by `user_can(… 'project.edit_questions')`, EXECUTE revoked from anon; INVOKER so entity RLS also applies |
| V5 Validation | yes | Triggers refuse cross-project refs, answer-breaking bounds, stale versions for every writer |
| V2/V3/V6 | no | unchanged |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Crafted import/UUID attaches a question to another tenant's category | Tampering / Info disclosure | `validate_question_category_project` (DEFINER, every writer) |
| Category moved to another project dragging questions' meaning | Tampering | category-side `project_id` move guard |
| Lost update between two admins | Tampering (integrity) | `enforce_row_version`, OV007 |
| Answer counts leak entity participation to a non-admin | Info disclosure | `user_can` gate, no EXECUTE for anon, zero rows otherwise |
| Refusal text leaks a candidate UUID to the admin UI | Info disclosure (minor) | Code-only mapping in 246 (OV012); message never displayed |
| Definer trigger function callable as RPC | Elevation | REVOKE from PUBLIC, anon, authenticated (FH census) |

## Sources

### Primary (HIGH)
- `apps/supabase/supabase/schema/103-questions.sql`, `105-answers.sql`, `011-validation-functions.sql` (lines 153–290, 338–410), `010-utility-functions.sql`, `501-bulk-operations.sql`, `504-admin-rpcs.sql`, `505-question-rpcs.sql`, `503-entity-rpcs.sql` (`admin_get_entity_user_data`), `507-admin-contestant-rpcs.sql` (`admin_update_entity`), `104-nominations.sql`, `303-column-grants.sql`, `400-storage.sql` (cleanup trigger)
- `apps/supabase/supabase/migrations/00015_entity_version_guard.sql`, `00027_question_drafts.sql`
- `apps/supabase/supabase/tests/database/68-entity-version-guard.test.sql`, `76-preference-order-questions.test.sql`, `07-rpc-security.test.sql`, `60-function-hardening.test.sql`, `00-helpers.test.sql`
- `apps/supabase/scripts/lint-schema.mjs`; `scripts/assert-rpc-return-nullability.mjs`; `packages/supabase-types/RPC-NULLABILITY.md`
- `packages/data/src/objects/questions/base/multipleChoiceQuestion.ts`, `variants/multipleChoiceCategoricalQuestion.ts`; `packages/dev-seed/src/emitters/answers.ts`, `generators/QuestionsGenerator.ts`
- `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts`, `dataWriter/supabaseDataWriter.ts`
- `.claude/skills/database/SKILL.md`, `rls-policy-map.md`; `.agents/code-review-checklist.md`; `CLAUDE.md`
- Measurements on the local Postgres (rolled back / temp objects only): trigger semantics table, cross-project acceptance, MCC out-of-bounds aggregate, trigger lists, migration version `00027`
- `git` refs `origin/feat/voter-production-readiness` (`b2dbd66c7`), `origin/feat/v2.18-contestant-production` (`3a1a776fc` local; remote `fffb45739`)

### Secondary
- Milestone research `research/SUMMARY.md`, `ARCHITECTURE.md` (Pattern 2), `PITFALLS.md` (pitfalls 1 and 7); Phase 242 `242-RESEARCH.md`, `242-01-SUMMARY.md`, `242-VERIFICATION.md`

### Not reachable
- `www.postgresql.org` (outside the session's allowed network): the firing-order and `UPDATE OF` semantics were measured locally instead; EvalPlanQual (A1) remains assumed.

## Metadata

**Confidence breakdown:**
- Guards' design: HIGH — each follows an in-repo precedent, and the two non-obvious mechanics (trigger order, `UPDATE OF` firing, ms truncation) were measured.
- MCC rule: MEDIUM-HIGH — interpretation (A6) chosen on measured data; operator may prefer the strict variant.
- Pitfalls: HIGH for repo-derived, MEDIUM for A1–A3.

**Research date:** 2026-12-13
**Valid until:** the next schema change on this branch, Phase 244's merge, or a new migration on v2.20 / v2.18.
