---
phase: 212-ranking-questions-in-the-database-and-bulk-import
reviewed: 2026-12-10T11:20:01Z
depth: standard
files_reviewed: 25
files_reviewed_list:
  - apps/supabase/supabase/migrations/00026_preference_order_questions.sql
  - apps/supabase/supabase/schema/000-enums.sql
  - apps/supabase/supabase/schema/011-validation-functions.sql
  - apps/supabase/supabase/schema/103-questions.sql
  - apps/supabase/supabase/schema/105-answers.sql
  - apps/supabase/supabase/tests/database/76-preference-order-questions.test.sql
  - apps/supabase/supabase/migrations.manifest.json
  - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
  - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
  - packages/app-shared/src/data/customData.type.ts
  - packages/app-shared/src/data/extendedData.type.ts
  - packages/app-shared/src/data/schemas/storedAnswers.schema.ts
  - packages/app-shared/src/data/schemas/storedAnswers.schema.test.ts
  - packages/dev-seed/package.json
  - packages/dev-seed/src/emitters/answers.ts
  - packages/dev-seed/src/emitters/latent/project.ts
  - packages/dev-seed/src/generators/QuestionsGenerator.ts
  - packages/dev-seed/src/templates/_helpers/buildMinimal.ts
  - packages/dev-seed/src/templates/_helpers/buildMinimal.test.ts
  - packages/dev-seed/tests/emitters/answers.test.ts
  - packages/dev-seed/tests/generators/QuestionsGenerator.test.ts
  - packages/dev-seed/tests/latent/project.test.ts
  - packages/supabase-types/src/database.ts
  - .claude/skills/database/SKILL.md
  - .claude/skills/database/schema-reference.md
findings:
  critical: 1
  warning: 4
  info: 3
  total: 8
status: issues_found
---

# Phase 212: Code Review Report

**Reviewed:** 2026-12-10T11:20:01Z
**Depth:** standard
**Files Reviewed:** 25
**Status:** issues_found

## Summary

Reviewed `git diff 16994a2e1..HEAD` on the phase's files: the migration, the schema files, the pgTAP file, the generated types, the data provider bridge, the app-shared types and schema, the dev-seed emitters and generators, and the database skill docs.

What holds:
- The migration matches the schema files. The four function bodies (`validate_answer_value`, `validate_question_choices`, `validate_answers_jsonb`, `validate_question_type_change`) were extracted from both and diffed: they are identical. The manifest entry is present.
- Every new or re-created function keeps `SET search_path = ''` and schema-qualifies its calls. None of them is SECURITY DEFINER, and no table, RLS policy or grant changes. After the DROP and CREATE, the applied ACL of `validate_answer_value` is the same default as before (PUBLIC, anon, authenticated, service_role), and the function reads no table.
- `ALTER TYPE ... ADD VALUE` in the same migration as the function bodies is safe, because plpgsql does not resolve the enum literal until run time.
- Trigger order on `questions` is correct: `validate_question_choices_before_insert_or_update` sorts before `validate_question_type_change_trigger`, so the settings rule runs first, as the pgTAP case at line 552 expects.
- The generated `database.ts` matches the schema change (the new enum label, and the optional `p_custom_data` argument).
- The SQL answer bounds follow `getEffectiveRankingBounds` for every question the settings trigger admits: neither bound set means n..n, otherwise `min ?? 1` to `max ?? n`.

The main problem is where the database and `@openvaa/data` disagree about what a valid ranking question is. The database admits choice ids that the data model refuses outright, and it refuses bounds that the data model accepts and clamps.

## Critical Issues

### CR-01: The database admits ranking questions that `@openvaa/data` cannot construct (numeric and blank choice ids), and one such question breaks the project's whole question load

**File:** `apps/supabase/supabase/schema/103-questions.sql:158-167` (identical in `migrations/00026_preference_order_questions.sql`). Pinned by `tests/database/76-preference-order-questions.test.sql:123,399`.

**Issue:** For `preferenceOrder`, `validate_question_choices` admits any choice id that is a JSON string or number, including `1`, `""` and `"  "`. The data model refuses these:
- `ChoiceQuestion`'s constructor (`packages/data/src/objects/questions/base/choiceQuestion.ts:25`) calls `validateChoices`.
- `validateChoices` (`packages/data/src/utils/choice.ts:7-17`) runs every id through `ensureId`.
- `ensureId` (`packages/data/src/utils/ensureValue.ts:20-22`) accepts only a non-blank **string**.

The Supabase data provider passes `row.choices` through unchanged (`supabaseDataProvider.ts:637-646`). So a ranking question with numeric or blank ids, which the database stores and the pgTAP file pins as valid ("a ranking question with numeric choice ids is stored"), makes `new PreferenceOrderQuestion(...)` throw `DataProvisionError`. `DataRoot.provideData` (`packages/data/src/root/dataRoot.ts:764-785`) builds the whole collection inside one `update()` with no per-object catch, so one such row fails `provideQuestionData` for **every** question of the project in the voter and contestant apps. A single bulk import or admin edit can take the opinion section down.

There is a second disagreement on the answer side. The data model matches answer ids to choices as text (`` `${c.id}` === `${id}` ``, `choiceQuestion.ts:44`), but `is_valid_choice_id` matches them by JSONB type (`p_choice_ids @> jsonb_build_array(p_value)`), so the two layers judge `"1"` against a choice id `1` differently.

The phase set out to make the SQL rule agree with the data-model rule. A ranking-specific id rule was the place to close this gap, and the phase codified the divergence instead.

**Fix:** For `preferenceOrder`, require non-blank string ids, which is what `ensureId` accepts:
```sql
IF jsonb_typeof(p_choice -> 'id') != 'string' OR btrim(p_choice ->> 'id') = '' THEN
  RAISE EXCEPTION 'Ranking question choice ids must be non-blank strings';
END IF;
```
With that rule, the uniqueness check `count(DISTINCT c ->> 'id')` is exact. In the answer branch, refuse non-string items (`jsonb_typeof(p_item) != 'string'`). Turn the two pgTAP cases at lines 123 and 399 into refusals, and add a blank-id refusal. Drop `q2: { value: [3, 1] }` from the app-shared schema test, or keep it only as a legacy-shape case. Because migration 00026 has not shipped, change it in place rather than adding 00027.

## Warnings

### WR-01: The database refuses bounds above the choice count, which `getEffectiveRankingBounds` defines as valid and clamps

**File:** `apps/supabase/supabase/schema/103-questions.sql:179,195` (and the migration)

**Issue:** `assertValidRankingBounds` says outright: "Bounds above the choice count are valid", and `getEffectiveRankingBounds` clamps both bounds to `choiceCount`. The settings trigger instead raises `min must be between 1 and the number of choices` and `max must be between 1 and the number of choices`. So the two layers do not agree on what a valid question is.

In practice, an admin who removes a choice from a question with `max = n` is refused, even when no stored answer would become invalid. They must lower `max` first and then remove the choice. Question data that the data model accepts, for example from the local adapter's static data or a template authored against `@openvaa/data`, cannot be imported. The dev-seed test (`tests/emitters/answers.test.ts`, "bounds above the choice count") even asserts the clamping behaviour that the database then forbids.

**Fix:** Either drop the `> p_choice_count` arms and keep the `LEAST` clamp in `validate_answer_value` (applied to `p_min` as well, see IN-01), so that SQL implements `getEffectiveRankingBounds` exactly; or tighten `assertValidRankingBounds` to refuse bounds above the choice count. Either way, one rule holds in both layers, and the `customData.type.ts` TSDoc follows it.

### WR-02: The text-based uniqueness check misses ids that are the same JSON number (`1` and `1.0`)

**File:** `apps/supabase/supabase/schema/103-questions.sql:165`

**Issue:** `count(DISTINCT c ->> 'id')` compares the ids' text forms. Measured on the local Postgres: for `[{"id":1},{"id":1.0}]` the text count is 2 (so the question passes as unique), but `count(DISTINCT c -> 'id')` is 1. The two choices are the same JSONB value, so `is_valid_choice_id` cannot tell them apart. They are also the same JS number after `JSON.parse`, so the data model sees a duplicate id. The comment ("unique compared as text, so 1 and "1" collide") covers only one of the two collision classes. CR-01's fix (string ids only) removes the problem. If numeric ids are kept, this check is wrong.

**Fix:** With string-only ids (CR-01), nothing more is needed. Otherwise, check both forms:
```sql
IF (SELECT count(DISTINCT c ->> 'id') FROM jsonb_array_elements(NEW.choices) c) != p_choice_count
   OR (SELECT count(DISTINCT c -> 'id') FROM jsonb_array_elements(NEW.choices) c) != p_choice_count THEN
```

### WR-03: Changed comments keep historical narrative, against CLAUDE.md Comment Hygiene

**File:** `packages/app-shared/src/data/schemas/storedAnswers.schema.ts:28,56`; `packages/app-shared/src/data/schemas/storedAnswers.schema.test.ts:88`

**Issue:** The phase rewrote these comments (it replaced the `:NNN-NNN` line references), so they fall under the rule that "every comment added or changed" carries no historical narrative. They still narrate the past: "so rejecting `[1, 2]` was an internal asymmetry as well", "Rejecting the plain-string form did not cost the field; it cost the entity's WHOLE answer blob", and "so rejecting the array form was an internal asymmetry as well as a divergence from the database". This history belongs in the commit message.

**Fix:** State only the present constraint, for example: "The union also admits `[1, 2]`, matching the bare `z.number()` admitted for a single choice." And: "A plain string is accepted because `parseAnswersColumn` discards the whole answer blob on any parse failure."

### WR-04: The pgTAP test pins the exact enum label list and count

**File:** `apps/supabase/supabase/tests/database/76-preference-order-questions.test.sql:30-45`

**Issue:** `enum_has_labels` asserts the complete, ordered list of ten labels, and the description says "has ten labels". Adding the next question type breaks a ranking test that has nothing to do with it. The checklist says: "no exact counts that grow with the codebase".

**Fix:** Assert only what the phase owns, for example `SELECT ok('preferenceOrder' = ANY(enum_range(NULL::public.question_type)::text[]), 'RANK: question_type has the preferenceOrder label')`. If "appended last" matters, assert that the last element is `preferenceOrder`.

## Info

### IN-01: The bounds clamp in `validate_answer_value` covers `max` but not `min`

**File:** `apps/supabase/supabase/schema/011-validation-functions.sql:278-279`

**Issue:** `p_max` is clamped with `LEAST(..., p_choice_count)`, but `p_min := COALESCE(p_min, 1)` is not. While the settings trigger refuses bounds above n, the clamp is dead code. If WR-01 is resolved by allowing such bounds, the missing `min` clamp becomes a bug: a question with `min = 5` and three choices would accept no answer at all, whereas `getEffectiveRankingBounds` gives a min of 3.

**Fix:** `p_min := LEAST(COALESCE(p_min, 1::numeric), p_choice_count::numeric);`, or remove the clamp if WR-01 keeps the stricter rule.

### IN-02: `CATEGORICAL_TYPES` now includes a non-categorical type

**File:** `packages/dev-seed/src/generators/QuestionsGenerator.ts:63-67`

**Issue:** The constant lists `preferenceOrder` under a name that says "categorical", but it really means "types that get the three-choice set".

**Fix:** Rename it, for example to `THREE_CHOICE_TYPES`, or keep the TSDoc wording "take the categorical choice set" and rename to `CATEGORICAL_CHOICE_SET_TYPES`.

### IN-03: Adding a choice is refused whenever any unbounded ranking is stored

**File:** `apps/supabase/supabase/schema/105-answers.sql:117-121` (behaviour pinned at `76-...test.sql:573`)

**Issue:** This is consistent with the data model: a complete ranking becomes partial when a choice is added. But it means that once anyone has answered a ranking question with no bounds, an admin can never add a choice without first setting bounds or clearing the answers. The refusal message ("type, choices or bounds") does not say which of the three caused it. This is not a defect, but the admin-facing guide should document it, and the message could name the rule that failed.

**Fix:** Document the constraint in the publishers' guide when the admin UI for ranking questions lands.

---

_Reviewed: 2026-12-10T11:20:01Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
