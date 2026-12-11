---
phase: 212-ranking-questions-in-the-database-and-bulk-import
fixed_at: 2026-12-10T12:54:23Z
review_path: .planning/workstreams/preference-order/phases/212-ranking-questions-in-the-database-and-bulk-import/212-REVIEW.md
iteration: 1
findings_in_scope: 5
fixed: 5
skipped: 0
status: all_fixed
---

# Phase 212: Code Review Fix Report

**Fixed at:** 2026-12-10T12:54:23Z
**Source review:** .planning/workstreams/preference-order/phases/212-ranking-questions-in-the-database-and-bulk-import/212-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 5 (CR-01, WR-01..WR-04)
- Fixed: 5 (WR-02 by the CR-01 fix, confirmed)
- Skipped: 0
- Info: IN-01 fixed with WR-01; IN-02 and IN-03 left open (out of scope, see below)

## Fixed Issues

### CR-01: The database admits ranking questions that `@openvaa/data` cannot construct

**Files modified:** `apps/supabase/supabase/migrations/00026_preference_order_questions.sql`, `apps/supabase/supabase/migrations.manifest.json`, `apps/supabase/supabase/schema/103-questions.sql`, `apps/supabase/supabase/schema/011-validation-functions.sql`, `apps/supabase/supabase/tests/database/76-preference-order-questions.test.sql`, `packages/app-shared/src/data/schemas/storedAnswers.schema.ts`, `packages/app-shared/src/data/schemas/storedAnswers.schema.test.ts`, `.claude/skills/database/SKILL.md`, `.claude/skills/database/schema-reference.md`
**Commit:** e1e67a505
**Applied fix:** For `preferenceOrder`, `validate_question_choices` refuses a choice id that is not a JSON string or is blank (`~ '^\s*$'`, the same test as `ensureId`), with the message `Ranking question choice ids must be non-blank strings`. `validate_answer_value` refuses a ranking item that is not a string (`Each item in ranking answer must be a string choice ID`). Migration 00026 was edited in place (it has not shipped), the manifest hash was updated, and the schema files stay identical with it (`check:schema-equivalence` EQUAL). pgTAP: the numeric-id question case is now a refusal, the numeric-ranking answer case is now a refusal, the `1`/`"1"` collision case became an empty-id refusal, and a whitespace-only (space + tab) id refusal was added (plan 59 -> 60). Seen red against the unedited migration: 10 failures (tests 15-17, 19-21, 38-41), including "no exception" for the numeric, empty and whitespace-only ids and the wrong message for numeric answer items; green after `yarn db:reset`. The app-shared ranking case no longer pins numeric ids, and the schema comment no longer says a ranking item is validated only through `is_valid_choice_id`. The database skill states the new id rule.

**Decision note:** this supersedes the "string or number" wording of D-05 and D-12 in 212-CONTEXT.md. CR-01 was confirmed by the orchestrator; 212-CONTEXT.md itself is not edited here.

### WR-02: The text-based uniqueness check misses `1` and `1.0`

**Commit:** e1e67a505 (by the CR-01 fix)
**Applied fix:** None needed. Confirmed on the local database after the reset: inserting a `preferenceOrder` question with choices `[{"id":1},{"id":1.0}]` is refused with `Ranking question choice ids must be non-blank strings`. With string-only ids, `count(DISTINCT c ->> 'id')` is exact.

### WR-04: The pgTAP test pins the exact enum label list and count

**Files modified:** `apps/supabase/supabase/tests/database/76-preference-order-questions.test.sql`
**Commit:** 229892b4c
**Applied fix:** `enum_has_labels` with the full ordered list was replaced by `ok('preferenceOrder' = ANY (enum_range(NULL::public.question_type)::text[]), 'RANK: question_type has the preferenceOrder label')`. Position is not asserted: `check:schema-equivalence` already catches a label added in the wrong place.

### WR-01: The database refuses bounds above the choice count, which `getEffectiveRankingBounds` clamps

**Files modified:** `apps/supabase/supabase/migrations/00026_preference_order_questions.sql`, `apps/supabase/supabase/migrations.manifest.json`, `apps/supabase/supabase/schema/011-validation-functions.sql`, `packages/dev-seed/src/emitters/answers.ts`, `packages/dev-seed/tests/emitters/answers.test.ts`
**Commit:** 32f4e998b
**Applied fix:** D-04 is kept: 212-CONTEXT.md says the database is "deliberately stricter than the data class, which clamps bounds above n". The inconsistencies around that decision are fixed:
- `validate_answer_value` no longer clamps `max` with `LEAST(..., p_choice_count)`. The settings trigger refuses such a bound on every insert and update, so the clamp was dead code, and it covered `max` only (IN-01). Migration 00026 edited in place, manifest hash updated.
- dev-seed: the `rankingBoundsOf` case "bounds above the choice count" (which asserted the clamp the database forbids) was dropped. The `rankingBoundsOf` TSDoc now says the database refuses such a bound, so the data model's clamp never applies to a seeded question.

**Left by design:** `@openvaa/data` (`assertValidRankingBounds`, `getEffectiveRankingBounds`, Phase 211) still accepts bounds above the choice count and clamps them. So the two layers deliberately disagree on that input, and the database is the stricter one. In practice, an admin removing a choice from a question with `max = n` must lower `max` first, and question data with bounds above n (for example, the local adapter's static data) cannot be imported. `customData.type.ts` already documents the database rule ("refuses a bound outside 1 to the number of choices"), so it was not changed. Overruling D-04 means changing 212-CONTEXT.md and the discussion document.

### WR-03: Changed comments keep historical narrative

**Files modified:** `packages/app-shared/src/data/schemas/storedAnswers.schema.ts`, `packages/app-shared/src/data/schemas/storedAnswers.schema.test.ts`
**Commit:** e6b1b2952
**Applied fix:** The three cited comments now state the present constraint only: "The union also admits `[1, 2]`, matching the bare `z.number()` it admits for a single choice"; "A plain string must be accepted because `parseAnswersColumn` degrades any parse failure to `undefined`, which would discard the entity's WHOLE answer blob, not just this field"; "Admitting the array form matches the database and the bare `z.number()` the union admits for a single choice". The section header of the same test block ("The four shapes ... this schema used to reject", "Each rejection was TOTAL") was rewritten the same way and no longer gives a count, because the block now holds five cases.

## Info not fixed

- **IN-02** (`CATEGORICAL_TYPES` naming in `QuestionsGenerator.ts`): out of scope. It is a rename that does not follow from these fixes.
- **IN-03** (adding a choice is refused under a stored unbounded ranking): a documentation item for the publishers' guide when the admin UI for ranking questions lands. There is no code change.

## Gates

- `yarn db:reset` with the edited migration (no E2E run in flight, checked with `pgrep`).
- pgTAP full suite: 84 files, 3854 tests, PASS. `76-preference-order-questions`: 60/60.
- `yarn db:lint:sql`: exit 0. The 3 warnings are the existing unindexed foreign keys on tables this phase does not touch.
- `yarn db:types`: `packages/supabase-types/` unchanged.
- `yarn check:schema-equivalence`: EQUAL.
- `yarn assert:migrations-frozen`: 26 migrations match the manifest.
- `yarn assert:comment-hygiene`: 0 violations.
- `yarn lint:check` (turbo lint, typecheck, every assert): exit 0.
- Unit tests: dev-seed 1279/1279, app-shared 276/276, frontend `supabaseDataProvider.test.ts` 130/130.
- Targeted E2E against `tests/e2e-runs/212-full`, all with void null and wrapper exit 0:
  - `212-fix-voter-journey`: 4/4 green (voter-journey 2, delta +0)
  - `212-fix-contestant-journey`: 7/7 green (contestant-journey 3, delta +0)
  - `212-fix-perm-candidate-editing`: 820/820 green (perm-candidate-editing 37, delta +0; all 112 projects in the run, dependencies included, delta +0; 54.1 min)
  - No test failed, was flaky, was skipped or did not run in any of the three runs.

---

_Fixed: 2026-12-10T12:54:23Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
