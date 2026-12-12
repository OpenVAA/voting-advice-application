---
phase: 212-ranking-questions-in-the-database-and-bulk-import
plan: 01
subsystem: database
tags: [supabase, postgres, plpgsql, pgtap, migration, dev-seed, supabase-types, preferenceOrder]
requires:
  - Phase 211 decisions on effective ranking bounds (D-03; no Phase 211 code is imported)
provides:
  - question_type label 'preferenceOrder'
  - validate_answer_value(jsonb, question_type, jsonb, jsonb) with the ranking branch
  - ranking settings validation in validate_question_choices
  - edit guard over ranking bounds in validate_question_type_change
  - migration 00026_preference_order_questions.sql
  - regenerated supabase-types with the label and p_custom_data
  - dev-seed rankingBoundsOf, ranking emitter, buildMinimal ranking branch, choicesForType
affects:
  - 212-02 (provider lift, app-shared stubs; replaces rankingBoundsOf's rule with getEffectiveRankingBounds)
  - 213-216 (every writer of ranking answers is now validated by the database)
tech-stack:
  added: []
  patterns:
    - "enum label appended in the same migration as PL/pgSQL bodies that name it (no SQL-language body, CHECK or DEFAULT uses it)"
    - "refusal messages are constants without % interpolation, asserted verbatim by pgTAP"
key-files:
  created:
    - apps/supabase/supabase/migrations/00026_preference_order_questions.sql
    - apps/supabase/supabase/tests/database/76-preference-order-questions.test.sql
  modified:
    - apps/supabase/supabase/schema/000-enums.sql
    - apps/supabase/supabase/schema/011-validation-functions.sql
    - apps/supabase/supabase/schema/103-questions.sql
    - apps/supabase/supabase/schema/105-answers.sql
    - apps/supabase/supabase/migrations.manifest.json
    - packages/supabase-types/src/database.ts
    - packages/dev-seed/src/emitters/answers.ts
    - packages/dev-seed/src/emitters/latent/project.ts
    - packages/dev-seed/src/templates/_helpers/buildMinimal.ts
    - packages/dev-seed/src/generators/QuestionsGenerator.ts
    - packages/dev-seed/tests/emitters/answers.test.ts
    - packages/dev-seed/tests/latent/project.test.ts
    - packages/dev-seed/src/templates/_helpers/buildMinimal.test.ts
    - packages/dev-seed/tests/generators/QuestionsGenerator.test.ts
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
key-decisions:
  - "Migration name 00026_preference_order_questions.sql; the fourth parameter is p_custom_data jsonb DEFAULT NULL; pgTAP descriptions start RANK: "
  - "The refusal messages are the plan's catalogue (S1-S7, A1-A7), used verbatim by SQL and pgTAP"
  - "dev-seed computes ranking bounds in one exported helper, rankingBoundsOf, in src/emitters/answers.ts; 212-02 replaces its rule with Phase 211's getEffectiveRankingBounds"
  - "The edit-guard wrapper message now reads 'Cannot change question % type, choices or bounds: ...' (was 'type/choices'); no test or source pinned the old wording"
requirements-completed: [DB-01, DB-02, DB-03]
metrics:
  duration: ~55 min
  completed: 2026-12-10
  tasks: 3
  files: 18
---

# Phase 212 Plan 01: Ranking Questions in the Database Summary

The database stores `preferenceOrder` questions and checks their choice ids and `custom_data.min`/`max`. It validates ranking answers against the effective bounds, and it refuses a question edit that would leave a stored ranking invalid. All of this is one appended migration, `00026`. The regenerated types, dev-seed's ranking sites and the database-skill listings landed in the same commit as the schema change.

## What was built

- **`000-enums.sql`**: `'preferenceOrder'` is appended last to `question_type`.
- **`011` `validate_answer_value`**: a fourth parameter, `p_custom_data JSONB DEFAULT NULL`, and a `WHEN 'preferenceOrder'` branch with checks A1-A7 in the plan's order. The bounds are read as numeric, and only when `jsonb_typeof(p_valid_choices) = 'array'`. When neither bound is set, lo = hi = n. Otherwise lo = `COALESCE(min, 1)` and hi = `LEAST(COALESCE(max, n), n)`.
- **`103` `validate_question_choices`**:
  - `preferenceOrder` is added to the type gate.
  - After the existing per-choice loop come S1 (each id is a string or number) and S2 (`count(DISTINCT c ->> 'id')`, compared as text).
  - Then S3-S6 check each bound. A bound must be a JSON number and integral via `numeric = trunc(numeric)`, and is never cast to integer.
  - Last comes S7.
  - The `custom_data` column comment now names ranking questions.
- **`105`**:
  - `validate_answers_jsonb` selects `q.custom_data` and passes it to the validator.
  - `validate_question_type_change`'s early return also compares `custom_data -> 'min'` and `-> 'max'` (only those two keys), and both calls pass `NEW.custom_data`.
- **`00026_preference_order_questions.sql`** contains, in order:
  - the banner and its WHAT IT ADDS / CHANGES / LEAVES sections;
  - `ADD VALUE 'preferenceOrder'`;
  - `DROP FUNCTION public.validate_answer_value (jsonb, public.question_type, jsonb)`;
  - the four PL/pgSQL functions, each with its header comment and with its body copied programmatically from the formatted `schema/` text.

  The file has no transaction boundaries, no `LANGUAGE sql` and no GRANT or REVOKE. Its manifest sha256 is `0aa804ae…d3bd2a7`.
- **`database.ts`**: regenerated. It gains the enum member in `Enums` and `Constants`, and `p_custom_data?: Json` on `validate_answer_value`.
- **dev-seed**:
  - **The ranking emitter.** `rankingBoundsOf(choiceCount, customData)` is exported and has TSDoc. The emitter's `case 'preferenceOrder'` makes one `faker.helpers.arrayElements(ids, { min, max })` call, and returns null when there are no ids.
  - **The other sites.** The latent fallback arm includes `preferenceOrder`. `buildMinimal`'s `defaultAnswerForQuestion` gives the first `min` ids in choice order, or `{ value: null }` when there are no choices. `choicesForType` was extracted from `QuestionsGenerator.generate`, and `preferenceOrder` gets the categorical choices. `TYPE_ROTATION` is unchanged.

## Gates

| Gate | Result |
|---|---|
| pgTAP 76 at 00025 (red) | `Failed 59/59 subtests`, no `Bad plan`; `Files=2, Tests=68`, Result: FAIL (`evidence/212-01-red-00025.txt`) |
| pgTAP 76 at 00026 (green) | `Files=2, Tests=68`, Result: PASS (`evidence/212-01-green-00026.txt`) |
| Full pgTAP suite on a fresh `yarn db:reset` | `Files=84, Tests=3853`, Result: PASS (`evidence/212-01-pgtap-full.txt`) |
| `max(version)` / `validate_answer_value` overloads | `00026` / exactly 1, identity args `p_answer_val jsonb, p_q_type question_type, p_valid_choices jsonb, p_custom_data jsonb` |
| `yarn db:lint:sql` | exit 0 ("No schema errors found"; Splinter 0 errors, 3 FK-index warnings in tables this plan does not touch) |
| `yarn check:schema-equivalence` | exit 0, EQUAL (run twice: before and after the negative control) |
| `yarn assert:migrations-frozen` | exit 0, 26 migrations in the manifest |
| `yarn assert:comment-hygiene` / `assert:rpc-nullability` | exit 0 / exit 0 (0 violations each) |
| `yarn typecheck` / `yarn typecheck:tests` | exit 0 / exit 0 |
| `yarn workspace @openvaa/dev-seed test:unit` | 77 files, 1280 tests passed (1272 after Task 2) |
| `yarn workspace @openvaa/dev-seed lint` / `typecheck` | exit 0 (15 pre-existing warnings in untouched generators) / exit 0 |
| prettier `--check` on touched SQL, test and TS files | clean |

## Negative controls

The SQL mutations were applied with `psql` to the local database only, then restored by re-applying the `schema/` bodies. A `yarn db:reset` followed before the full suite.

1. **Edit guard without its `custom_data` clause**: 76 went `Failed 4/59`. Red were "raising min above a stored ranking's length", "lowering max below a stored ranking's length", "lowering max below an organization's stored ranking", and "adding a choice under a stored complete ranking". The last one is a cascade: QA kept the max 2 that was not refused, so A7 fired instead of A6.
2. **`validate_question_choices` without the uniqueness check**: `Failed 2/59`, the repeated-id case and the `1`/`"1"` case.
3. **Uniqueness compared as jsonb (`c -> 'id'`) instead of text**: `Failed 1/59`, only the `1`/`"1"` case.
4. **Equivalence**: a one-character change (`knowN`) inside the ranking comment of `validate_answer_value` in `schema/011` made `yarn check:schema-equivalence` exit 1 with that line in the diff. It was reverted with the Edit tool, and the re-run exited 0 (EQUAL).
5. **dev-seed off-by-one**: `pickRanking`'s upper bound was temporarily `max + 1`. The "max only" and "both bounds" length assertions went red (`2 failed | 14 passed`). The bound was restored.

## TDD evidence (red before green)

- **pgTAP 76**: wholly red at 00025 (59/59), then green at 00026.
- **dev-seed emitter and latent tests**: 13 red before the branch existed, then 39/39 green. The "null without choices" case passed vacuously at red, because the default arm returns null.
- **Task 3**: 5 red before the branches. These were the four `defaultAnswerForQuestion` ranking cases and `choicesForType('preferenceOrder')`. Then 29/29 green. The `choicesForType` extraction was run green on the existing generator tests (33/33) before the new cases were written.

## Targeted E2E (after the last code commit, HEAD `565cd80d9`)

| Project | Run dir | Wrapper exit | Run totals (incl. setup deps) | Project passed / skipped | Last full run (`211-full`) | Delta |
|---|---|---|---|---|---|---|
| voter-journey | `tests/e2e-runs/212-01-voter-journey` | 0 | 4/4, failed 0, flaky 0, didNotRun 0 | 2 / 0 | 2 | 0 |
| contestant-journey | `tests/e2e-runs/212-01-contestant-journey` | 0 | 7/7, failed 0, flaky 0, didNotRun 0 | 3 / 0 | 3 | 0 |
| perm-candidate-editing | `tests/e2e-runs/212-01-perm-candidate-editing` | 0 | 820/820, failed 0, flaky 0, didNotRun 0 | 37 / 0 | 37 | 0 |

No run was void. No spec changed, so there are no title pins to record. The packages were built (`yarn build`, exit 0) before the first run. The baseline is `211-full` (1018/1018), the last full run on disk. STATE.md still names `206-full`, whose per-project counts are identical.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Import order in `buildMinimal.ts`**
- **Found during:** Task 3 lint.
- **Issue:** `simple-import-sort/imports` flagged the new `rankingBoundsOf` import.
- **Fix:** `eslint --fix` on the file, before the commit.
- **Commit:** 565cd80d9

**2. [Rule 2 - Completeness] Extra skill listing rows**
- `schema-reference.md` also gained a `validate_question_choices()` function row and a `validate_question_choices_before_insert_or_update` trigger row. Neither was listed before. The plan named only the existing rows, but both functions now carry ranking rules.

### Notes

- **`database.ts` diff.** `yarn db:types` was re-run after the full pgTAP suite, so the persistent test helpers that suite creates are present again, as in the committed file. The committed diff therefore carries only the enum member, the `Constants` entry and `p_custom_data`.
- **How the work was ordered.** The schema edits were written in one pass rather than as a thin slice first. The first `yarn db:reset` already turned all 59 assertions green, so no dead end was hidden by the wider change.

## Known Stubs

None.

## Threat Flags

None. T-212-01..07 are mitigated as planned. The ranking branch keeps `SET search_path = ''`, SECURITY INVOKER, the default ACL and constant messages. Bounds are compared as numeric and never cast to integer.

## Commits

- `c56d06f6b` test(212-01): add failing pgTAP for ranking questions and answers [db]
- `a61bafa5a` feat(212-01): preferenceOrder questions, ranking answer validation and migration 00026 [db] [package]
- `565cd80d9` feat(212-01): ranking answers in buildMinimal and ranking choices in the questions generator [package]

## Self-Check: PASSED

All created files and the three task commits were found.
