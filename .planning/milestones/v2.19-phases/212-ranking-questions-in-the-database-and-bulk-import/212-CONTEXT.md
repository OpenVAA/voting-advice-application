# Phase 212: Ranking Questions in the Database and Bulk Import - Context

**Gathered:** 2026-12-09
**Status:** Ready for planning
**Source:** `.planning/workstreams/preference-order/v2.19-211-213-DISCUSSION-POINTS.md` §0 and §B. The operator was away and asked for autonomous work; every decision is that document's ★ RECOMMENDED option. Overruling one means editing both files and re-planning.

<domain>
## Phase Boundary

The database stores `preferenceOrder` questions with validated bounds and validates ranking answers; `app-shared`, the generated types, dev-seed and the Supabase data provider know the type; bulk import of ranking questions is proven. Requirements DB-01..03. Depends on Phase 211 (the `PreferenceOrderQuestion` class and its effective-bounds getters). No template or base E2E dataset gains a ranking question here (Phase 216).

</domain>

<decisions>
## Implementation Decisions

### Factual baseline
- **D-01:** The discussion document's §0 facts 7–11 are this phase's baseline: no question-settings validation exists in the database today (DB-01 builds it); `bulk_import` is type-agnostic and `StoredAnswersSchema` already accepts a ranking, so DB-03's import and schema parts are proofs, not code changes; the type-change trigger refuses a choices edit that invalidates stored answers but fires on type/choices only; `yarn db:types` breaks two exhaustive switches in dev-seed; no phase owned the provider lift of bounds (now this phase's, D-08).

### Storage and effective bounds (B1, B2)
- **D-02:** A ranking question's bounds are stored as `custom_data.min` and `custom_data.max` (the number precedent). No new column; `questions.settings` is not used.
- **D-03:** Effective bounds, identical to Phase 211's class: neither set → exactly n; otherwise `[min ?? 1, max ?? n]`. If Phase 211's executed class differs, the class wins and the database follows it.

### Settings validation (B3)
- **D-04:** `validate_question_choices` (or a sibling it calls) gains `preferenceOrder`: at least 2 choices, each an object with an `id`, ids unique; each bound absent, null, or an integer with 1 ≤ min ≤ max ≤ n. Every refusal has a pgTAP test seen failing first. (The database is deliberately stricter than the data class, which clamps bounds above n.)

### Answer validation (B4, B5)
- **D-05:** `validate_answer_value` is dropped and re-created with a 4th parameter, the question's `custom_data` (DEFAULT NULL); `validate_answers_jsonb` and the type-change trigger both pass it. For `preferenceOrder` it refuses: a non-array; `[]`; any item that is not a string or number; a duplicate id; an id not among the question's choices; a count outside the effective bounds. Each refusal is paired with an accepted case in pgTAP. Clearing an answer is a null/absent value, which the existing write path already treats as unanswered.

### Question edits (B6)
- **D-06:** The type-change trigger also fires when `custom_data`'s bounds change, and refuses any question edit (choices or bounds) that would leave a stored ranking invalid — the existing invariant for every choice type. Phase 211's read-side drop of unknown ids stays as a safety net.

### Dev-seed (B7)
- **D-07:** `packages/dev-seed/src/emitters/answers.ts` emits a random valid ranking within the effective bounds; `emitters/latent/project.ts` falls back to it as it does for text; `generators/QuestionsGenerator.ts` gives the type choices; unit tests cover them. No template changes.

### Provider lift (B8)
- **D-08:** `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` lifts `custom_data.min/max` onto ranking question data exactly as it does for number rows, with a unit test; `packages/app-shared/src/data/customData.type.ts` documents `min`/`max` as applying to ranking questions too; the commented `preferenceOrder` stubs in `packages/app-shared/src/data/extendedData.type.ts` are uncommented or removed to match the shape actually used.

### Tests and proof (B9)
- **D-09:** One new pgTAP file, `apps/supabase/supabase/tests/database/76-preference-order-questions.test.sql`, holding every settings refusal, every answer refusal paired with an accepted case, D-06's edit refusals, and a `bulk_import` of a ranking question (service role) followed by a valid answer write. Each assertion is red before migration `00026` and green after. A unit test in `app-shared` pins that `StoredAnswersSchema` accepts a ranking.

### Plan split (B10)
- **D-10:** Two plans. 212-01: the `schema/` edits (`000-enums.sql` with the label last, `103-questions.sql`, `011-validation-functions.sql`, `105-answers.sql`), migration `00026_*` with its manifest line, and the pgTAP file written red first (DB-01, DB-02). 212-02: `yarn db:types`, the dev-seed cases, the provider lift, the app-shared stubs and test, the database-skill listings (enum count 9 → 10, pgTAP census), and the phase's closing full run (DB-03).

### Clarifications from research (2026-12-09, decided by the orchestrator while the operator was away)
- **D-11 (amends D-10):** The project rule that regenerated types and invalidated skill listings land in the same commit as the schema change (`apps/supabase/README.md`, the database skill's extension patterns, precedent 061a7b709) wins over D-10's split. 212-01 therefore also carries `yarn db:types`, dev-seed's two exhaustive-switch cases with their tests (they are keyed to the database enum, so they need no Phase 211 code), and the database-skill listings the schema change makes wrong (the pgTAP census re-measured, not incremented). 212-02 keeps the provider lift, the app-shared stubs and test, anything that needs Phase 211's executed class, and the phase's closing full run.
- **D-12 (extends D-04):** For `preferenceOrder`, the database also refuses a choice whose `id` is not a string or number, with its own refusal test.
- **D-13:** `buildMinimal`'s `defaultAnswerForQuestion` in dev-seed gains a ranking branch in this phase (a valid ranking within the effective bounds), so no seeding path emits a scalar for a ranking question.
- **D-14:** D-07's "`QuestionsGenerator` gives the type choices" is met by a small extracted, directly tested helper; `TYPE_ROTATION` is not changed, so seeded datasets stay as they are. Every pgTAP refusal asserts its exact error message (a bare `throws_ok` passes vacuously on the pre-migration enum error). The `StoredAnswersSchema` test's seen-failing control is a temporary deliberate break, reverted. Migration `00026` holds only PL/pgSQL bodies naming the label (no SQL-language function, CHECK, DEFAULT or explicit transaction naming it), keeps `SET search_path = ''`, and the type-change guard compares only `custom_data.min`/`max`. Run `yarn db:reset` before the first targeted run.

### Claude's Discretion
- Function and helper names inside the SQL, the migration's descriptive suffix, and the pgTAP plan count.

</decisions>

<specifics>
## Specific Ideas

- Research questions for this phase's researcher (not decisions): does the Supabase CLI run a migration file in one transaction? PostgreSQL refuses to use a new enum label in the transaction that adds it, so nothing in `00026` may cast `'preferenceOrder'` at creation time (SQL-language bodies, defaults, CHECKs; plpgsql bodies are fine). Confirm the label goes last in `000-enums.sql` so `yarn check:schema-equivalence` passes.

</specifics>

<canonical_refs>
## Canonical References

- `.planning/workstreams/preference-order/REQUIREMENTS.md` — DB-01..03 (and DATA-01/02 for what a valid ranking is)
- `.planning/workstreams/preference-order/ROADMAP.md` § Phase 212 and § Standing rules
- `.planning/workstreams/preference-order/v2.19-211-213-DISCUSSION-POINTS.md` — §0 and §B
- `.planning/workstreams/preference-order/phases/211-ranking-answers-in-the-data-model-and-matching/211-CONTEXT.md` — D-03/D-04 (class bounds)
- `apps/supabase/README.md` — the schema/migration/manifest procedure
- `.claude/skills/database/` — schema reference, RLS map, extension patterns (same-commit listing rule)
- `CLAUDE.md` — after a schema change: `yarn db:types`, `yarn db:lint:sql`

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `schema/103-questions.sql` `validate_question_choices` — extend for the new type
- `schema/011-validation-functions.sql` `validate_answer_value` — the multiple-choice branch is the starting point
- `schema/105-answers.sql` `validate_answers_jsonb`, `validate_question_type_change`
- `apps/supabase/supabase/tests/database/51-*`, `53-*` — existing `bulk_import` pgTAP patterns

### Established Patterns
- A schema change = the `schema/` edit + an appended migration (latest is `00025`) + a `migrations.manifest.json` line
- Multi-choice bounds are frontend-only today (`apps/frontend/src/lib/utils/multiChoiceValidity.ts`) — not to be copied

### Integration Points
- `packages/supabase-types/src/database.ts` (regenerated)
- `packages/dev-seed/src/emitters/answers.ts`, `emitters/latent/project.ts`, `generators/QuestionsGenerator.ts`
- `supabaseDataProvider.ts` bounds lift

</code_context>

<deferred>
## Deferred Ideas

- Ranking questions in the default and E2E base templates → Phase 216
- An Admin App question editor → out of scope (no question editor exists)

</deferred>

---

*Phase: 212-ranking-questions-in-the-database-and-bulk-import*
*Context gathered: 2026-12-09*

## Amendment (after code review, 2026-12-10)

- **D-05 / D-12 narrowed:** for `preferenceOrder`, a choice id and a ranking item must be a non-blank string, matching `ensureId` in `@openvaa/data`; numbers are refused (review finding CR-01, see `212-REVIEW-FIX.md`).
