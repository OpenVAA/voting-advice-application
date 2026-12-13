---
phase: 243-question-integrity-guards
plan: 01
subsystem: database
tags: [supabase, postgres, triggers, pgtap, migration, tenancy, optimistic-concurrency, refusal-codes]
requires: []
provides:
  - "public.validate_question_category_project() (SECURITY DEFINER, EXECUTE revoked from PUBLIC/anon/authenticated) and its triggers on questions (BEFORE INSERT OR UPDATE OF category_id, project_id) and question_categories (BEFORE UPDATE OF project_id); 23514"
  - "public.enforce_row_version() and its two `enforce_row_version` triggers (BEFORE UPDATE OF updated_at); OV007 on a stale version, 22023 on NULL"
  - "public.multiple_choice_selection_fits(jsonb, jsonb, jsonb), IMMUTABLE, the data model's effective-bounds rule"
  - "validate_question_type_change: multiple-choice newly-broken bounds arm; every refusal SQLSTATE OV012"
  - "public.admin_question_answer_counts(uuid) RETURNS TABLE (question_id, candidate_count, organization_count), INVOKER, gated by project.edit_questions"
  - "migration 00028_question_integrity_guards.sql and its manifest line; SQLSTATE OV012"
affects: [243-02, 244, 245, 246, 247]
tech-stack:
  added: []
  patterns:
    - "Version guard as a column-filtered BEFORE UPDATE OF updated_at trigger whose name sorts before set_updated_at"
    - "Red-first pgTAP through pg_temp.sqlstate_of / error_of (never raise) and to_regprocedure-guarded wrappers; every 'lives' fact paired with a refusal fact"
    - "pgTAP backdate helper that finds the version trigger by function (tgfoid = to_regproc(...)), NULL-safe before the function exists"
key-files:
  created:
    - apps/supabase/supabase/tests/database/79-question-integrity-guards.test.sql
    - apps/supabase/supabase/migrations/00028_question_integrity_guards.sql
    - .planning/workstreams/admin-content/phases/243-question-integrity-guards/scripts/applied-gate.sh
    - .planning/workstreams/admin-content/phases/243-question-integrity-guards/evidence/243-applied-versions.txt
    - .planning/workstreams/admin-content/phases/243-question-integrity-guards/evidence/243-01-red-00027.txt
    - .planning/workstreams/admin-content/phases/243-question-integrity-guards/evidence/243-01-preflight.md
    - .planning/workstreams/admin-content/phases/243-question-integrity-guards/evidence/243-01-concurrency.md
    - .planning/workstreams/admin-content/phases/243-question-integrity-guards/evidence/243-01-e2e.md
  modified:
    - apps/supabase/supabase/schema/011-validation-functions.sql
    - apps/supabase/supabase/schema/103-questions.sql
    - apps/supabase/supabase/schema/105-answers.sql
    - apps/supabase/supabase/schema/505-question-rpcs.sql
    - apps/supabase/supabase/migrations.manifest.json
    - packages/supabase-types/src/database.ts
    - packages/supabase-types/RPC-NULLABILITY.md
    - scripts/assert-rpc-return-nullability.mjs
key-decisions:
  - "Multiple-choice answers are not bound-checked at answer-write time; validate_answer_value's multipleChoiceCategorical branch is unchanged (16/327 seeded answers on seed_q_025 are out of bounds)"
  - "'Would break' = the stored answer fits the OLD effective bounds (or the old type was not multiple choice) and does not fit the NEW ones; loosening is always allowed"
  - "Tenancy refusals use 23514 (check_violation), not an OV code; the category-move guard is in scope"
  - "Version guard on updated_at (no version column), reusing OV007; trigger name enforce_row_version sorts before set_updated_at"
  - "Every 'stored answers would break' refusal of validate_question_type_change carries OV012 (Phase 244 takes OV013)"
  - "admin_question_answer_counts is SECURITY INVOKER gated by project.edit_questions; 'answered' = the key is present in answers (an empty-array entry counts) — differs from the data model's isAnswered; A4 stays open for the operator; 'parties' = public.organizations rows (A5)"
requirements-completed: [MODEL-05, MODEL-06]
duration: 63min
completed: 2026-12-13
---

# Phase 243 Plan 01: Question integrity guards Summary

**The database refuses a question naming another project's category (by UUID and through bulk_import's bare-UUID path, 23514), a category moving away from its questions (23514), a multiple-choice bound edit that newly breaks a stored answer (OV012), and a question or category save naming a stale `updated_at` (OV007, measured under concurrency); `admin_question_answer_counts` gives a question editor each question's candidate and organization answer counts — one migration `00028`, pgTAP `79` red 36/36 at 00027 and green at 00028.**

## Performance

- **Duration:** about 63 min (08:58Z – 10:01Z), most of it the 42-min `perm-candidate-editing` run
- **Started:** 2026-12-13T08:58Z
- **Completed:** 2026-12-13T10:01Z
- **Tasks:** 5 (Task 0 – Task 4)
- **Files modified:** 16 (8 code/schema/types, 8 planning evidence/scripts)

## Accomplishments

- `validate_question_category_project` (DEFINER, revoked from the API roles) with its two triggers; `bulk_import` by external id stays project-scoped (`resolve_external_ref`), its bare-UUID path is now refused.
- `enforce_row_version` with its two triggers; A1 measured: the second of two concurrent saves with the same read version is refused OV007 after the first commits.
- `multiple_choice_selection_fits` (the data model's `getEffectiveSelectionBounds` with MCC defaults) and the "newly broken" arm in `validate_question_type_change`; type, choices, ranking-bound and multiple-choice-bound refusals all carry OV012.
- `admin_question_answer_counts(uuid)` with its nullability record (§ 5, 3 columns, 0 overridden).

## Task Commits

1. **Task 0 + Task 1: gate script; RED pgTAP 79** — `f51a321c1` (test) `test(243-01): add failing pgTAP for question integrity guards [db]`
2. **Task 2 + Task 3: schema, migration 00028, types, nullability; A1, controls, gates** — `7d66f39eb` (feat) `feat(243-01): question integrity guards — category tenancy, multiple-choice bound refusal OV012, answer counts, version guard OV007, migration 00028 [db] [package]`
3. **Task 4: targeted E2E evidence** — `af563ef6c` (docs) `docs(243-01): targeted E2E evidence`

All three are on `origin/feat/admin-content-editing` (hashes after the pull-rebase; no conflict arose — 244's two `[package]` commits and 241's commits interleaved cleanly, and no `00029_*` was on HEAD or origin before 243's migration commit).

## pgTAP evidence

| Run | Gate line | Result |
|---|---|---|
| Red, 00-helpers + 79 at 00027 | `2026-12-13T09:00:25Z 358d72aab red last:00027 … verdict=ok` | `Failed 36/36 subtests`, `plan (36)`, no `Bad plan` (`evidence/243-01-red-00027.txt`) |
| Green, 00-helpers + 79 + 76 | `2026-12-13T09:03:47Z f51a321c1 green-apply last:00028 … verdict=ok` | `Files=3, Tests=117`, `Result: PASS` |
| Task 2 verify (79 + 76 + `db:lint:sql`) | `2026-12-13T09:05:23Z f51a321c1 task2-verify last:00028 … verdict=ok` | `Files=3, Tests=117`, PASS; lint exit 0 |
| Full suite | `2026-12-13T09:10:12Z f51a321c1 full-pgtap last:00028 … verdict=ok` | `Files=87, Tests=3956`, `Result: PASS` (07, 08, 60, 76, 78, 79 included) |

Every red cell failed for the reason it names: the parity cell read 12 NULLs (no helper), the bounds cells "no exception", the choices-removal and ranking cells `P0001` instead of `OV012`, the tenancy cells lived, the count cells read NULL, the version cells lived.

In the verify hold: triggers on `questions` in name order `…, enforce_external_id_immutability, enforce_row_version, set_updated_at, validate_entity_type_list, validate_question_category_project, validate_question_choices_before_insert_or_update, validate_question_type_change_trigger`; on `question_categories` `…, enforce_row_version, set_updated_at, validate_entity_type_list, validate_question_category_project`; `has_function_privilege('authenticated', 'public.validate_question_category_project()', 'EXECUTE')` = `f`.

The `admin_a` project-move fact (RLS already refuses it at 00027) appears only in the `is()` "an admin can neither move a question to another project nor insert one naming another project's category", paired with the `admin_a` INSERT naming QC_B_ONLY (`ARRAY['true', '23514']`); at 00027 it read `{true,00000}`.

The choices-removal cell (removing `c3` from QM) is a `validate_answer_value` invalid-choice refusal that now carries OV012; it is **not** evidence of the multiple-choice clamp, and no control counts it as such.

## Preflight aggregates (before any schema change)

From `evidence/243-01-preflight.md` (hold `2026-12-13T09:00:58Z 358d72aab preflight last:00027 … verdict=ok`):
- (a) cross-project question-category pairs: **0** on a fresh reset, **0** after `db:seed --template default`.
- (b) out-of-bounds MCC answers in the default project after `db:seed --template default`: **`seed_q_025` (min 2, max 3, 4 choices), 16 of 327** — matches the research figure.

## A1 concurrency verdict

**Holds.** `evidence/243-01-concurrency.md` (hold `2026-12-13T09:06:00Z f51a321c1 a1 last:00028 … verdict=ok`): session 1 (`BEGIN; UPDATE … updated_at = V; pg_sleep(5); COMMIT`) committed; session 2, started while session 1 held the row, with the same `V`, ended `ERROR: OV007: questions: the row has changed since it was read`. The stored row holds session 1's write only. No row-lock re-check is needed.

## Negative controls (each in its own hold: reset, gate, `psql` mutation, 00-helpers + 79)

| Control | Mutation | Gate line | Cells seen failing | Restore |
|---|---|---|---|---|
| Tenancy trigger dropped | `DROP TRIGGER validate_question_category_project ON public.questions` | `2026-12-13T09:06:55Z f51a321c1 control-tenancy last:00028 … verdict=ok` | 17/36: the UUID tenancy cells 11–19 (admin INSERT/UPDATE, admin pair, admin positive pair, service-role INSERT and project move, service-role pair, bulk_import bare-UUID pairs), plus downstream count/version cells after QS moved project | next hold's reset |
| MCC arm reverted (early return ranking-only) | `CREATE OR REPLACE validate_question_type_change` with `NEW.type != 'preferenceOrder'` | `…09:07:16Z … control-mcc-arm last:00028 … verdict=ok` | 7/36: cells 2–8 (both refusals, both messages, loosen/tighten pair, out-of-old-bounds pair, empty-array pair) | next reset |
| Strict rule ("does not fit the new bounds" alone) | the OLD-fit disjunct removed from both loops | `…09:07:36Z … control-strict last:00028 … verdict=ok` | 1/36: cell 7 "a tightening that breaks only answers already outside the old bounds is accepted" (QL) | next reset |
| Version trigger renamed | `ALTER TRIGGER enforce_row_version ON public.questions RENAME TO zz_enforce_row_version` | `…09:08:03Z … control-rename last:00028 … verdict=ok` | 5/36: cell 31 current-version write `{OV007,OV007,false}`, and 33–36; **the file did not abort** (backdate found `zz_enforce_row_version` by function) | next reset |
| Version trigger dropped (both tables) | `DROP TRIGGER enforce_row_version` on both | `…09:08:21Z … control-drop-version last:00028 … verdict=ok` | 8/36: cells 29–36 (both stale cells, both current pairs, unversioned pair, NULL cell, merge and bulk_import pairs) | next reset |
| Count gate removed | `admin_question_answer_counts` re-created without the `user_can` term | `…09:08:40Z … control-counts-gate last:00028 … verdict=ok` | 2/36: cells 25 (`candidate_a` no row) and 26 (`admin_b` no row) | next reset |
| Equivalence | one extra space in `IF NEW.updated_at IS NULL` in `schema/103` | (under the lock; no reset) | `check:schema-equivalence` exit 1 `DIFFERENT`, object `enforce_row_version()`; reverted with Edit, re-run exit 0 `EQUAL` | Edit revert |

## Gate results

- `yarn check:schema-equivalence` (under the lock): exit 0, `EQUAL`.
- `yarn db:lint:sql` (own reset + gate holds `lint` and `task2-verify`): exit 0; `No schema errors found`; Splinter 0 errors, 3 pre-existing unindexed-FK warnings (none on the touched tables).
- `yarn assert:migrations-frozen`: 28 migrations match the manifest.
- `yarn assert:rpc-nullability`: 5 RPCs, 0 violations.
- `yarn assert:comment-hygiene`: 0 violations.
- `yarn typecheck`: 25/25 tasks successful (no `--env-mode=loose` needed).
- `prettier --check` on every touched file: clean.
- `database.ts` regenerated with `yarn db:types` after the full pgTAP run in the same hold is byte-identical to the committed file (the two additions only: `admin_question_answer_counts`, `multiple_choice_selection_fits`).

## Targeted E2E (after the last code commit `7d66f39eb`)

From `evidence/243-01-e2e.md`: `voter-journey` 5/5, `contestant-journey` 7/7, `perm-candidate-editing` 826/826 (its dependency chain spans 112 projects); wrapper exit 0, failed/flaky/skipped/didNotRun 0, none void; gate lines `e2e-<project> has:00028 … verdict=ok`. Deltas against `242-full`: **0 for every project in all three runs** (named projects 3→3, 3→3, 37→37); **no title added or removed**.

## Code-review checklist (Supabase Backend)

| Item | Disposition |
|---|---|
| New content tables with common columns | n/a — no table added |
| RLS on new tables, 5-policy pattern | n/a — no table, no policy change |
| `(SELECT auth.uid())` scalar subqueries | n/a — no policy; the count RPC's gate is a scalar subquery `(SELECT COALESCE(public.user_can(...), false))` |
| Policies name `TO anon`/`TO authenticated` | n/a |
| New SECURITY DEFINER functions set `search_path = ''`, schema-qualified | yes — `validate_question_category_project` (`public.question_categories`, `public.questions`); every new function sets `search_path = ''` |
| B-tree indexes on `project_id` and FKs | n/a — no table or FK added |
| Trigger naming | yes — `validate_question_category_project`, `enforce_row_version` |
| pgTAP BEGIN/ROLLBACK + `create_test_data()` | yes |
| pgTAP patterns (`throws_ok` for expected errors) | yes — `throws_ok` with SQLSTATE for every refusal; `throws_like` for the entity-naming messages; paired `is()` for lives facts |

## Decisions Made

Copied from the plan (each an accepted research recommendation the operator may overrule):
- Multiple-choice answers are NOT bound-checked at answer-write time in this phase; `validate_answer_value`'s `multipleChoiceCategorical` branch is unchanged (no hunk inside it). A todo is recorded by 243-02.
- "Would break" = the stored answer fits the OLD effective bounds (or the old type was not multiple choice) and does not fit the NEW ones (A6). Loosening is always allowed, including over legacy out-of-bounds answers.
- The category-side move guard is in scope.
- A1 measured once with two psql sessions before the commit: holds.
- Tenancy refusals use 23514, not an OV code.
- The version guard is a trigger on `updated_at` reusing OV007; name `enforce_row_version` (sorts before `set_updated_at`).
- Every "stored answers would break" refusal carries OV012; Phase 244 takes OV013.
- The fit rule lives in `public.multiple_choice_selection_fits` (IMMUTABLE, INVOKER) in `011`.
- The count RPC is SECURITY INVOKER gated by `project.edit_questions`. "Answered" = the key is present in `answers` (an empty-array entry counts), which differs from the data model's `isAnswered`; **A4 stays open for the operator**. "Parties" = rows of `public.organizations` (A5).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] An empty or non-array answer could be "newly broken" by a type change into multiple choice**
- **Found during:** Task 2
- **Issue:** The interface's condition `NOT fits(NEW) AND (OLD.type IS DISTINCT FROM 'multipleChoiceCategorical' OR fits(OLD))` refuses a type change into multiple choice over a stored empty-array (or JSON-null) answer, because `fits` is false for it and the old-type disjunct is true — contrary to the stated rule that an empty selection never refuses.
- **Fix:** both loops ask the arm only when `jsonb_typeof(answer_value -> 'value') = 'array'` and the value is not `'[]'`. The "more"/"fewer" message is chosen by asking `multiple_choice_selection_fits` again with `maxSelections` nulled (fits → the max broke it → "more", else "fewer"), so the rule stays in the one helper.
- **Files modified:** `schema/105-answers.sql`, migration `00028`
- **Commit:** `7d66f39eb`
- **Note:** no 79 cell pins the type-change-into-MCC branch (79 was committed red before the guard was written); the empty-array cell covers the bounds-change path.

**2. [Rule 3 - Blocking] `assert-rpc-return-nullability.mjs` did not see the new RPC**
- **Found during:** Task 2 step 5
- **Issue:** the harvest matched only `) RETURNS TABLE (` on its own line; the formatter fuses a one-parameter declaration onto one line (`CREATE OR REPLACE FUNCTION public.admin_question_answer_counts (p_project_id uuid) RETURNS TABLE (`, prettier re-collapses a split form), so `--write` regenerated nothing and the gate passed without a § 5 — a silent hole.
- **Fix:** a second pattern `FUSED_RETURNS_TABLE_RE` for the fused form, and the backward scan for the declaration starts at the matched line. The derived region now lists 5 RPCs; § 5 was hand-written.
- **Files modified:** `scripts/assert-rpc-return-nullability.mjs` (not in the plan's file list), `packages/supabase-types/RPC-NULLABILITY.md`
- **Commit:** `7d66f39eb`
- **Note:** `eslint` on that script reports 6 pre-existing errors (func-style, no-console) on lines this change does not touch.

**3. [Process] `database.ts` written as the generator output of a full-suite database**
- **Found during:** Task 2 step 3
- **Issue:** `yarn db:types` after the 00-helpers + 79 + 76 subset also dropped `invitation_link_witness`, `invitation_link_witness_open` and `test_identity_registrations`, test instruments that `00z-invitation-link-witness.test.sql` installs and the committed file carries.
- **Fix:** committed only the two additions; then, in the full-pgtap hold, `yarn db:types` after the full suite regenerated a byte-identical file.
- **Commit:** `7d66f39eb`

**4. [Process] Assertion count 36, not 37**
- The first draft declared `plan (37)` for 36 assertions; corrected before the red run (`GUARD: ` occurs 37 times: 36 descriptions and the header).

## Issues Encountered

None blocking. `perm-candidate-editing`'s targeted run executes its full dependency chain (826 tests, 42 min).

## Known Stubs

None.

## Threat Flags

None — the new surfaces (the DEFINER trigger function, the count RPC) are in the plan's threat register (T-243-01…06) and each has its pgTAP cell and control.

## Next Phase Readiness

- 243-02: skill listings (OV007 widened to questions/categories, OV012, the two triggers, the RPC), the answer-write bound todo, the number re-check, and the phase's full E2E run (expected 1028, deltas 0 against `242-full`).
- Phase 244 takes `00029` and `OV013` on top of `00028` (already on origin).
- Phases 245/246: send the exact `updated_at` string as the version; map OV007 → `changed`, OV012 → stored answers would break; A2 (PostgREST passes the trigger SQLSTATE for a table `.update()`) is still to be checked there.

## Self-Check: PASSED

- FOUND: apps/supabase/supabase/tests/database/79-question-integrity-guards.test.sql
- FOUND: apps/supabase/supabase/migrations/00028_question_integrity_guards.sql
- FOUND: evidence/243-applied-versions.txt, 243-01-red-00027.txt, 243-01-preflight.md, 243-01-concurrency.md, 243-01-e2e.md; scripts/applied-gate.sh
- FOUND on origin/feat/admin-content-editing: f51a321c1, 7d66f39eb, af563ef6c
