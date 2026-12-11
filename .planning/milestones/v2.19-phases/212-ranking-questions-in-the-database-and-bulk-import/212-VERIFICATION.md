---
phase: 212-ranking-questions-in-the-database-and-bulk-import
verified: 2026-12-10T11:30:00Z
status: passed
score: 4/4 roadmap criteria verified (12/12 plan must-have truths)
overrides_applied: 0
---

# Phase 212: Ranking Questions in the Database and Bulk Import — Verification Report

**Phase Goal:** A ranking question and its answers can be stored, and the database refuses every ranking the data model would not accept.
**Verified:** 2026-12-10
**Status:** passed
**Re-verification:** No (initial verification)

Every result below comes from code read on the tree or a command run during this verification. Nothing is taken from the SUMMARYs. The one exception is the full E2E run `212-full`, which was read from its `summary.json` and not re-run, as instructed.

## Goal Achievement

### Roadmap Success Criteria

| # | Criterion | Status | Evidence |
|---|-----------|--------|----------|
| 1 | `preferenceOrder` questions are stored with their choices and optional min/max. Unsatisfiable settings are refused, each with a pgTAP test (DB-01) | VERIFIED | The applied DB has the enum label (pgTAP 76 #1). `validate_question_choices` (103-questions.sql and migration 00026) now covers `preferenceOrder` and adds S1–S7: id type, id uniqueness compared as text, whole-number min/max, 1..n range, min ≤ max. pgTAP 76 #4–#26 cover the accepted and refused settings, each refusal with its exact message. bulk_import stores a ranking question and refuses min>max (#55–#57). |
| 2 | Answer validation accepts a valid ranking and refuses duplicates, non-choice ids and counts outside the bounds. Each refusal has a pgTAP test seen failing first (DB-02) | VERIFIED | The `WHEN 'preferenceOrder'` branch of `validate_answer_value` has A1–A7. The bounds rule matches `getEffectiveRankingBounds` in packages/data. Accept cases are #27–#35 (including an organization). Refusal cases are #36–#46. Edit protection is #47–#54. Red-first evidence `evidence/212-01-red-00025.txt` shows 59/59 failing at 00025. pgTAP 76 re-run now: 59/59 ok. |
| 3 | The app-shared stored-answer schema and the regenerated supabase-types know `preferenceOrder`. Bulk import of ranking questions succeeds on a local database (DB-03) | VERIFIED | `database.ts` has the enum label and `p_custom_data?`. `yarn db:types` re-run against the applied DB gives no git diff. `StoredAnswersSchema` test accepts string and numeric id rankings with their order kept (passes). `QuestionTypeSettings` and `AnswerValue` have live `preferenceOrder` members. bulk_import pgTAP #55–#59 pass on the local DB. |
| 4 | One appended migration. `yarn db:types` and `yarn db:lint:sql` pass on the applied database | VERIFIED | One new migration, `00026_preference_order_questions.sql`, is in the manifest. `schema_migrations` tops out at 00026. `yarn assert:migrations-frozen` exit 0. `yarn db:lint:sql` exit 0 (0 errors, 3 pre-existing FK-index warnings, which the `--fail-on warning` gate accepts). `yarn db:types` exit 0 with no drift. `yarn check:schema-equivalence`: EQUAL. |

### Plan Must-Have Truths

| # | Truth (abridged) | Status | Evidence |
|---|------------------|--------|----------|
| 1 | 212-01: settings S1–S7 enforced by INSERT and bulk_import | VERIFIED | pgTAP 76 #4–#26, #55–#57 |
| 2 | 212-01: answers A1–A7 on candidates and organizations, null accepted | VERIFIED | pgTAP 76 #27–#46. Live probes: `[1,1.0]` refused as duplicate, partial ranking with no bounds refused, scalar refused |
| 3 | 212-01: narrowing edits of choices or min/max refused naming the entity; widening accepted | VERIFIED | `validate_question_type_change` compares `custom_data -> 'min'/'max'` and passes `NEW.custom_data`. The trigger fires on every UPDATE, not on a column list. pgTAP #47–#54 |
| 4 | 212-01: every assertion red at 00025, green at 00026, exact messages | VERIFIED | red evidence file shows 59/59 failing; green now |
| 5 | 212-01: one migration; exactly one 4-arg `validate_answer_value`, `search_path = ''`; lint and equivalence pass | VERIFIED | `pg_proc` lists only `validate_answer_value(jsonb,question_type,jsonb,jsonb)`. All three callers in schema/ pass custom_data. The gates were re-run |
| 6 | 212-01: supabase-types know the label and the 4th argument | VERIFIED | database.ts lines 1768–1776, 1821, 1979 |
| 7 | 212-01: every dev-seed path (emitter, latent fallback, buildMinimal) emits a valid ranking or null; `choicesForType` gives choices | VERIFIED | `case 'preferenceOrder'` → `pickRanking` in the emitter. The 4 dev-seed test files pass: 68/68 |
| 8 | 212-02: the provider lifts numeric `custom_data.min/max` for ranking rows | VERIFIED | `row.type === 'number' \|\| row.type === 'preferenceOrder'` in `getQuestionData`. The provider test builds a `PreferenceOrderQuestion` and asserts `effectiveMin/effectiveMax/requiresCompleteRanking`. The frontend file passes: 130/130 |
| 9 | 212-02: `StoredAnswersSchema` accepts string and numeric rankings, order kept | VERIFIED | test passes, 11/11 |
| 10 | 212-02: `CustomData` docs, plus `QuestionTypeSettings`/`AnswerValue` members | VERIFIED | diff read |
| 11 | 212-02: dev-seed bounds via `getEffectiveRankingBounds` from `@openvaa/data`, now a declared dependency | VERIFIED | import in answers.ts; `"@openvaa/data": "workspace:^"` in dev-seed package.json |
| 12 | 212-02: phase full run `212-full` green, total = last full run + deltas | VERIFIED | summary.json: wrapperExit 0, void null, 1018/1018, failed/flaky/skipped/didNotRun 0. Run head `5b694689f` is the last code commit, and only `.planning/` changed after it. 211-full was 1018 and the deltas are +0 |

**Score:** 4/4 roadmap criteria, 12/12 plan truths

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `apps/supabase/supabase/migrations/00026_preference_order_questions.sql` | VERIFIED | `ADD VALUE 'preferenceOrder'`, drops the 3-arg validator, re-creates 4 functions; applied |
| `apps/supabase/supabase/tests/database/76-preference-order-questions.test.sql` | VERIFIED | 59 assertions, all `RANK: `-prefixed; passes |
| `apps/supabase/supabase/schema/011-validation-functions.sql`, `103-questions.sql`, `105-answers.sql`, `000-enums.sql` | VERIFIED | equal to migrations per check:schema-equivalence |
| `packages/supabase-types/src/database.ts` | VERIFIED | regenerated, no drift |
| `packages/dev-seed/src/emitters/answers.ts` | VERIFIED | `rankingBoundsOf` delegates to `getEffectiveRankingBounds` |
| `apps/frontend/.../supabaseDataProvider.ts` and `.test.ts` | VERIFIED | lift and tracer test |
| `packages/app-shared/src/data/{customData.type,extendedData.type}.ts`, `schemas/storedAnswers.schema{,.test}.ts` | VERIFIED | |
| `evidence/212-02-full-run.md` | VERIFIED | reconciles 212-full against 211-full |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| 105-answers.sql `validate_answers_jsonb` | `validate_answer_value` | selects `q.custom_data`, passes it as the 4th argument | WIRED |
| 105-answers.sql `validate_question_type_change` | `validate_answer_value` | `NEW.custom_data`, on min/max change | WIRED |
| migration 00026 | schema/ | byte-equivalent function bodies | WIRED (EQUAL) |
| buildMinimal.ts | answers.ts | imports `rankingBoundsOf` | WIRED |
| supabaseDataProvider.ts | `PreferenceOrderQuestionData.min/max` | top-level lift | WIRED (tracer test) |
| dev-seed answers.ts | `@openvaa/data` | `getEffectiveRankingBounds` | WIRED |

### Behavioral Spot-Checks and Gates (run during this verification)

| Check | Result | Status |
|-------|--------|--------|
| `supabase test db 00-helpers + 76-preference-order-questions` | 68 tests, PASS | PASS |
| `yarn db:lint:sql` | exit 0, 0 errors | PASS |
| `yarn db:types` then `git status` | exit 0, no diff | PASS |
| `yarn check:schema-equivalence` | EQUAL, exit 0 | PASS |
| `yarn assert:migrations-frozen` | 26 migrations match the manifest | PASS |
| `yarn assert:comment-hygiene` | 0 violations | PASS |
| dev-seed vitest (4 files) | 68/68 | PASS |
| app-shared storedAnswers test | 11/11 | PASS |
| frontend supabaseDataProvider test | 130/130 | PASS |
| Rolled-back SQL probes: `[1,1.0]` answer, partial ranking with no bounds, scalar answer, `min: 1e300` | refused with A5, A6, A1 and S5 | PASS |
| `tests/e2e-runs/212-full/summary.json` (read, not re-run) | 1018/1018, wrapperExit 0, not void | PASS |

### Probe Execution

No probes are declared by this phase. The pgTAP file and the gates above serve the same purpose and were run.

### Requirements Coverage

| Requirement | Source Plan | Status | Evidence |
|-------------|-------------|--------|----------|
| DB-01 | 212-01 | SATISFIED | criterion 1 |
| DB-02 | 212-01 | SATISFIED | criterion 2 |
| DB-03 | 212-01, 212-02 | SATISFIED | criterion 3 |

REQUIREMENTS.md maps only DB-01..03 to Phase 212, so no requirement is orphaned.

### Anti-Patterns Found

| File | Pattern | Severity | Impact |
|------|---------|----------|--------|
| (code under apps/, packages/) | No TBD/FIXME/XXX/TODO/HACK and no planning references in added lines | — | none |
| `.planning/workstreams/preference-order/REQUIREMENTS.md` | the traceability row for DB-03 still reads "In progress (212-02)" although its checkbox is ticked | Info | bookkeeping only; the orchestrator should set it to Complete |
| `.planning/workstreams/preference-order/ROADMAP.md` | the second progress table row for 212 reads "0/0 Not started" while the first reads "2/2 Complete" | Info | bookkeeping only |

### Advisory Observations (not gaps)

- **Bounds are stricter than the data model, by design.** The database refuses `min`/`max` above the number of choices, while `getEffectiveRankingBounds` clamps them. D-04 records this as deliberate. Refusing more settings does not let through any ranking the data model would refuse.
- **One settings edge case.** Choice ids `1` and `1.0` are both stored, because the settings rule compares them as text ("1" and "1.0") and they differ. The data model stringifies both to `"1"`, so to it they are duplicate choice ids. This is not a ranking the database wrongly accepts: answers compare ids as jsonb numerics, and `[1,1.0]` is refused as a duplicate. An empty-string choice id `""` is also accepted. Both are worth noting for a later hardening pass and do not block the goal.

### Human Verification Required

None. This phase is database and data-layer only, and every behaviour is covered by pgTAP, unit tests or the full E2E run.

### Gaps Summary

There are no gaps. The single appended migration 00026 stores ranking questions with validated settings. Every malformed, duplicate, non-choice or out-of-bounds ranking is refused on every write path (the answers trigger, the question-edit trigger and bulk_import), and each refusal is pinned by a pgTAP assertion that failed at 00025 and passes now. The types, app-shared, the provider lift and dev-seed are wired to the data package's single bounds rule. All database gates pass when re-run, and the phase's full E2E run is green at its last code commit.

---

_Verified: 2026-12-10_
_Verifier: Claude (gsd-verifier)_
