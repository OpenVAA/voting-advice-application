---
phase: 245-category-and-question-management
plan: 12
subsystem: database
tags: [supabase, pgtap, migration, rls, questions, reorder, db, package]
requires:
  - 245-01 phase scripts (applied-gate.sh) and baseline
  - public.user_can, project.edit_questions, the questions/question_categories UPDATE policies
  - cascade_question_delete_to_answers (105), the questions -> question_categories foreign key (103)
provides:
  - public.admin_reorder_questions(p_project_id uuid, p_order jsonb) RETURNS void (SECURITY INVOKER)
  - SQLSTATE OV013 `question set changed`
  - migration 00036_admin_reorder_questions.sql and its manifest entry
  - database.ts entry admin_reorder_questions { Args: { p_order: Json; p_project_id: string }; Returns: undefined }
  - pgTAP 83-admin-reorder-questions (25 assertions, MANAGE-05 database half included)
affects: [245-13]
tech-stack:
  added: []
  patterns:
    - invoker-rights writer: explicit user_can gate, set comparison on plain SELECTs after FOR UPDATE, per-UPDATE expected count vs ROW_COUNT
    - pgTAP reads after a write in one assertion go through volatile pg_temp functions (fresh snapshot)
key-files:
  created:
    - apps/supabase/supabase/migrations/00036_admin_reorder_questions.sql
    - apps/supabase/supabase/tests/database/83-admin-reorder-questions.test.sql
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-12-db.md
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-12-red-00035.txt
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-12-green-00036.txt
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-12-control-{red,green,a,ae,b,c,d,e}.txt
  modified:
    - apps/supabase/supabase/schema/505-question-rpcs.sql
    - apps/supabase/supabase/migrations.manifest.json
    - packages/supabase-types/src/database.ts
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
    - .claude/skills/database/rls-policy-map.md
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-applied-versions.txt
decisions:
  - "Numbers 00036 / 83 / OV013 were free on HEAD, origin/feat/admin-content-editing, origin/akita-ship-wip and origin/feat/voter-production-readiness"
  - "The set comparison reads plain SELECTs, not the locked rows, so an RLS-hidden row reaches the ROW_COUNT check (42501) instead of turning into a false OV013"
  - "The row-count pgTAP cell hides a row with a restrictive UPDATE policy (the plan's primary mechanism), which a probe showed reaches the row-count check"
  - "The explicit user_can gate is belt-and-braces: without it, the row-count check alone still refuses non-editors with 42501 (control a); without both, the call is a silent no-op (control ae)"
  - "RPC-NULLABILITY.md unchanged: assert-rpc-return-nullability covers RETURNS TABLE functions only, and this function returns void"
metrics:
  duration: ~25 min
  completed: 2026-12-14
---

# Phase 245 Plan 12: admin_reorder_questions Summary

`public.admin_reorder_questions(p_project_id, p_order)` stores a whole new order of a project's categories and questions in one transaction, or nothing at all. It refuses a caller without `project.edit_questions` (42501), a malformed payload (22023) and a payload whose set of categories and questions differs from the stored one (OV013, `question set changed`). It writes only the rows that move, and if an UPDATE affects fewer rows than must move, it refuses the whole order with 42501. pgTAP 83 also pins MANAGE-05's database half: deleting a question removes its answers, and deleting a category that still holds questions is refused with 23503.

## Numbers taken

Migration **00036**, pgTAP **83**, SQLSTATE **OV013**. None of the four refs carried them: HEAD and origin/feat/admin-content-editing top out at 00035 / 82 / OV012, akita-ship-wip at 00032 / 79 / OV010, and v2.20 at 00027 / 77 / OV010. Details are in `evidence/245-12-db.md`.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | 233d61f21 | test(245-12): failing admin_reorder_questions pgTAP [db] |
| 2+3 | 8fe17012a | feat(245-12): admin_reorder_questions — atomic, permission- and staleness-checked question order, OV013, migration 00036 [db] [package] |

Task 2's work (function, migration, manifest, types) is committed together with Task 3 in the single `[db] [package]` commit, as Task 3 specifies.

## Red / green

- RED at 00035 (`red last:00035 … verdict=ok`): 25 planned and 25 ran. Cells 1-20 (the reorder cells) failed and cells 21-25 (MANAGE-05) passed. No "Bad plan".
- GREEN at 00036: `green-apply` ran 83, 80 and 81 together and passed (`Files=4, Tests=112`). `task2-verify` passed 83 and `db:lint:sql` exited 0. `control-green` passed all 25 cells of the final file.
- After the test changed, RED was proved again on the final file (`control-red`, function dropped at 00036): cells 1-20 failed and 21-25 passed.

## Negative controls

| Control | Mutation | Cells red |
|---|---|---|
| a | no `user_can` gate | none: the row-count check refuses non-editors on its own (recorded as the plan allows) |
| ae | no gate and no ROW_COUNT check | 2-4 (silent no-op, `00000`) and 20 |
| b | no OV013 set comparison | 8-14 |
| c | no `IS DISTINCT FROM` | 19 (every row written) |
| d | DROP TRIGGER cascade_question_delete_to_answers | 23 (answers stay) |
| e | no ROW_COUNT check | 20 (the partial order lands) |
| schema equivalence | doubled space in the copied body | exit 1 DIFFERENT, then exit 0 EQUAL after revert |

## Gates (exits)

- Full pgTAP: 0 (`Files=91, Tests=4064`, PASS; gate `full-pgtap last:00036 … verdict=ok`)
- `yarn db:lint:sql`: 0 (gate `db-lint`; 0 errors and the 3 existing unindexed-FK warnings)
- `yarn check:schema-equivalence`: 0 (EQUAL)
- `yarn assert:migrations-frozen`: 0 (36 migrations)
- `yarn assert:rpc-nullability`: 0
- `yarn assert:comment-hygiene`: 0
- `yarn typecheck`: 0 (25/25 tasks, no `--env-mode=loose` fallback needed)
- `yarn workspace @openvaa/frontend test:unit`, the whole suite: 0 (482 files passed and 1 skipped; 12898 tests passed and 33 skipped)
- `prettier --check` on every touched file: 0

No E2E run. No route, page or helper calls the function until 245-13, and no spec or fixture changed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Test-only fixes before the committed RED**
- **Found during:** Task 1
- **Issue:** (a) Backdating via `SELECT pg_temp.backdate(...) FROM question_categories` raised `cannot ALTER TABLE … used by active queries`. (b) A scalar subquery in the same assertion as a write read the assertion's pre-write snapshot: the empty-category delete answered `00000`, but the row was still counted.
- **Fix:** One `pg_temp.backdate_project_a()`, and post-write reads through volatile `pg_temp` functions (`order_a`, `written_a`, `category_exists`).
- **Files modified:** 83-admin-reorder-questions.test.sql
- **Commit:** 233d61f21

**2. [Rule 1 - Bug] Row-count cell mechanism corrected after RED**
- **Found during:** Task 3 (RLS probe)
- **Issue:** The RED commit hid the row with a BEFORE UPDATE trigger. Its comment said a restrictive policy would be refused at the lock as OV013. That is wrong for this function: the set comparison reads plain SELECTs, and a restrictive UPDATE policy reaches the ROW_COUNT check (42501). This was probed at 00036.
- **Fix:** Section 6 now uses `CREATE POLICY … AS RESTRICTIVE FOR UPDATE` (the plan's primary mechanism), with the comment corrected. RED was proved again on the final file (`control-red`), and GREEN and every control were rerun on it.
- **Files modified:** 83-admin-reorder-questions.test.sql
- **Commit:** 8fe17012a

**3. [Rule 3 - Blocking] Regenerated database.ts from a reset with no test run**
- **Found during:** Task 2
- **Issue:** `yarn db:types` ran in the same hold after pgTAP, as Task 2 step 3 chains it. It also emitted the pgTAP helper functions, which persist after `00-helpers` runs.
- **Fix:** Discarded that output and regenerated after a fresh reset and gate (`types last:00036`). The diff adds only `admin_reorder_questions`.
- **Commit:** 8fe17012a

**4. [Addition] Control ae**
- Control a left every cell green: the row-count check refuses non-editors on its own. An extra combined control (no gate and no ROW_COUNT check) shows that the 42501 cells depend on one of the two. Recorded in `rls-policy-map.md`.

Paths: the plan's `/home/user/voting-advice-application` was read as `/home/user/wt-245` throughout, per the 245-01 deviation and the orchestrator.

## Items for the operator

- None are blocking. A9 holds as accepted: moved rows get a new `updated_at`, so an edit page open on a moved question meets OV007 on save. This is stated in `schema-reference.md` ("Question order").
- 245-13 adds `REFUSAL_CODES.questionSetChanged = 'OV013'`. The skill already names OV013 and says it enters `REFUSAL_CODES` with its first frontend caller.

## Known Stubs

None.

## Threat Flags

None: the new surface (one authenticated RPC) is the one in the plan's threat model. T-245-44, T-245-45, T-245-46 and T-245-48 are mitigated and proved by cells and controls.

## Self-Check: PASSED

- FOUND: apps/supabase/supabase/migrations/00036_admin_reorder_questions.sql
- FOUND: apps/supabase/supabase/tests/database/83-admin-reorder-questions.test.sql
- FOUND: evidence/245-12-db.md
- FOUND: commits 233d61f21, 8fe17012a on origin/feat/admin-content-editing
