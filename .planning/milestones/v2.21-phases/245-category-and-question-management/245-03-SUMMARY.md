---
phase: 245-category-and-question-management
plan: 03
subsystem: frontend admin writer
tags: [supabase, admin-app, questions, tdd, optimistic-concurrency]
requires:
  - 245-02 row schemas, column lists, QuestionAnswerCountsSchema, generateCategoryExternalId
  - public.enforce_row_version (OV007), admin_question_answer_counts
provides:
  - SupabaseAdminWriter.readQuestionManagement / questionAnswerCounts / getQuestion / getQuestionCategory
  - SupabaseAdminWriter.setQuestionDraft / setCategoryDraft / updateQuestionCategory (version-guarded)
  - SupabaseAdminWriter.createQuestionCategory / deleteQuestion / deleteQuestionCategory
  - Types QuestionManagementOutcome, AnswerCounts, AnswerCountsOutcome, QuestionReadOutcome, QuestionCategoryReadOutcome, QuestionCategoryFields, CreateCategoryOutcome, DeleteOutcome, DeleteCategoryOutcome (re-exported from #lib/api/adminWriter.ts)
  - REFUSAL_CODES.notEmpty = '23503'
affects: [245-06 .. 245-13]
tech-stack:
  added: []
  patterns: [version-guarded table update through `updated_at: expectedVersion` + `versionedWriteOutcome`]
key-files:
  created:
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-03-probe.md
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-03-e2e.md
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/refusalCodes.ts
    - apps/frontend/src/lib/api/adminWriter.ts
    - scripts/assert-project-scoped-queries.mjs
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-applied-versions.txt
decisions:
  - "PostgREST passes the enforce_row_version SQLSTATE through as error.code = 'OV007' (probed), so table updates map changed by isRefusal(error, 'entityChanged')"
  - "A version-guarded update that returns no row (not visible, other project) answers failure, as the plan specifies"
  - "getQuestion answers failure, not not-found, when the question is visible but its category is not (an inconsistency, not a missing row)"
  - "createQuestionCategory reports every insert error by code, then retries once on 23505 only"
metrics:
  duration: ~35 min
  completed: 2026-12-14
---

# Phase 245 Plan 03: Question-management writer Summary

`SupabaseAdminWriter` now has ten question-management methods, all on the admin's own session under RLS, none on the service role, and none of them throw for a database refusal. They cover the draft-inclusive reads of both tables, answer counts through `admin_question_answer_counts` with the adapter's project, version-guarded draft and category writes (OV007 → `changed`), category creation (a draft placed last, with a generated external id and one retry on a duplicate), and the two deletes (23503 → `notEmpty`).

## Probe

The probe ran in one stack hold: `db:reset`, then `applied-gate.sh 245-03-probe last 00035` (`verdict=ok`), then `db:seed --template e2e/base`, then a throwaway script kept outside the repository. A project admin on its own session updated a question with the current `updated_at`: no error. The same update with the now-stale value returned **`error.code = OV007`**. Cleanup left 0 users under the probe prefix. Details are in `evidence/245-03-probe.md`.

## Methods

`readQuestionManagement`, `questionAnswerCounts`, `getQuestion`, `getQuestionCategory`, `setQuestionDraft`, `setCategoryDraft`, `createQuestionCategory`, `updateQuestionCategory`, `deleteQuestion`, `deleteQuestionCategory`. Two module helpers support them: `versionedWriteOutcome` and `pickCategoryFields`, which writes only the seven editable columns. There is also one private reader, `#readCategory`.

## Commits

| Task | Gate | Commit | Message |
|------|------|--------|---------|
| 1 | RED | e7cc4edf9 | test(245-03): failing tests for the question-management writer |
| 2 | GREEN | e16be64bf | feat(245-03): question-management reads and writes in SupabaseAdminWriter |
| 2 | evidence | 2cdcb7350 | docs(245-03): targeted E2E evidence |

All three are pushed to `origin/feat/admin-content-editing`. TDD gates: `test(...)` comes before `feat(...)`. No refactor commit was needed.

## Tests

- The `describe('question management')` block has **33** `it(` cases (`awk` over the block). The plan asked for at least 24.
- RED at e7cc4edf9: `-t 'question management'` exited 1 with 33 failed. `-t 'nomination review'` exited 0 with 14 passed. The whole file had 33 failed and 62 passed.
- GREEN: the whole writer test file passes, 95/95.
- The microsecond version constant `'2026-12-13T10:00:00.123456+00:00'` is asserted byte for byte on the update payload.

## Gates

| Gate | Exit | Result |
|------|------|--------|
| writer test file | 0 | 95 passed |
| `yarn lint:check` | 0 | passed (includes project-scoped-queries, adapter-casts, comment-hygiene) |
| `yarn workspace @openvaa/frontend check` | 0 | 4104 files, 0 errors, 0 warnings |
| `yarn workspace @openvaa/frontend test:unit` (whole suite) | 0 | 469 files (468 passed, 1 skipped); 12699 tests (12666 passed, 33 skipped), +33 over 245-02 |
| `packages/dev-seed` `projectScopingGate.test.ts` | 0 | 121 passed (re-run after the guard edit) |
| staged-path guard (before every commit) | — | printed nothing |

All acceptance greps hold:
- The ten method signatures: 10.
- `updated_at: expectedVersion`: 3.
- `get_questions` in the writer: 0. Drafts are read from the tables.
- `notEmpty: '23503'`: 1.
- `isRefusal(error, 'notEmpty')`: 1.
- Lines added to `W` that mention the service role: 0.
- `new Date(` added to `W`: 0.

## E2E

Run `245-03-admin-contestants` at HEAD e16be64bf: wrapper exit 0, not void, restore ok. admin-contestants passed 47/47 against a baseline of 47, so the delta is +0. `project-pins.mjs` exited 0 with no title added or removed. The two setup and teardown dependencies passed 1/1 each. The delta is 0 for every other project and no title pins changed. Details are in `evidence/245-03-e2e.md`.

## Deviations from Plan

1. **[Environment] Worktree.** Every command ran in `/home/user/wt-245`, not `/home/user/voting-advice-application`, as in 245-01 deviation 1.
2. **[Rule 3 - Blocking] `scripts/assert-project-scoped-queries.mjs` gained a disposition, `admin_question_answer_counts: 'requires p_project_id'`, plus its TSDoc paragraph.** The guard fails any adapter RPC call without a written disposition, so `lint:check` would have gone red. The call passes `p_project_id`, which satisfies check 4. This file is outside the plan's `files_modified`.
3. **[Test-harness] Mock extensions beyond the plan's list.** The plan names `delete` and `range`. The mock also has per-call `_pages` and `_inserts` queues, so the multi-page read and the duplicate-retry insert can be driven. Existing tests do not use them, and their behaviour is unchanged.
4. **[Design detail] `getQuestion` reads the category after the question**, by `category_id`. A visible question whose category is not visible answers `failure` and is logged. It does not answer `not-found`.
5. **[Design detail] Failure log label in `readQuestionManagement`.** When either paged read throws, the failure is logged under `question_categories.select`, because one `try` covers both tables. A parse failure is labelled by its own table.

## Known Stubs

None.

## Threat Flags

None. T-245-08/09/10/11/13 are mitigated as planned: no service role, `scopedFrom` on every access, `updated_at: expectedVersion` on every guarded write, the counts RPC called with the adapter's project, and outcomes that carry types only.

## Notes for the operator

- A version-guarded update on a row that is not visible answers `failure`, not `not-found`, as the plan's tests specify. The routes in 245-06 to 245-10 should treat `failure` after a successful read as "reload".
- The reorder method is not part of this plan. It arrives with its migration in 245-13.

## Self-Check: PASSED

- `evidence/245-03-probe.md` and `evidence/245-03-e2e.md` exist.
- Commits e7cc4edf9, e16be64bf and 2cdcb7350 are in `git log` and pushed.
