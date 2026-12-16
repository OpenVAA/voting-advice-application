---
phase: 247-question-import-and-export
plan: 07
subsystem: database
tags: [import, rpc, pgtap, migration, staleness, ov007, ov012, answer-guard]
requires:
  - phase: 247-06
    provides: "ImportCommit shapes: creates as whole bulk_import items, updates as external_id plus changed keys with null for a clear and never draft; auto categories { external_id, draft: true, sort_order }; ImportEvidence { kind, external_id, updated_at | null }"
  - phase: 247-01
    provides: "migration 00039 and pgTAP 84 reserved; phase scripts (applied-gate, e2e-hold, project-pins)"
provides:
  - "public.admin_import_questions(p_project_id uuid, p_data jsonb, p_versions jsonb) RETURNS jsonb: the one version-checked, project-stamped, all-or-nothing commit"
  - "public.admin_question_answers_fit(p_project_id uuid, p_questions jsonb) RETURNS TABLE (external_id text, fits boolean): read-only fits check"
  - "private.question_change_rechecks_answers and private.answer_fits_question_change: the answer guard's two tests, shared by validate_question_type_change and the fits check"
  - "pgTAP 84-admin-import-questions (61 assertions)"
affects: [247-08, 247-12, 247-16]
tech-stack:
  added: []
  patterns:
    - "Import commit = shape checks, FOR UPDATE locks, version compare as timestamptz, then bulk_import in the same transaction"
    - "Read-only preview checks call the same private per-answer helper as the trigger instead of a rolled-back dry run"
key-files:
  created:
    - apps/supabase/supabase/migrations/00039_admin_import_questions.sql
    - apps/supabase/supabase/tests/database/84-admin-import-questions.test.sql
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-07-db.md
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-07-e2e.md
  modified:
    - apps/supabase/supabase/schema/105-answers.sql
    - apps/supabase/supabase/schema/505-question-rpcs.sql
    - apps/supabase/supabase/migrations.manifest.json
    - packages/supabase-types/src/database.ts
    - packages/supabase-types/RPC-NULLABILITY.md
    - scripts/assert-project-scoped-queries.mjs
    - scripts/assert-rpc-return-nullability.mjs
    - apps/frontend/src/lib/api/adapters/supabase/utils/refusalCodes.ts
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-applied-versions.txt
key-decisions:
  - "[Phase 247] admin_import_questions completes an update item for a stored question with the stored type, category (as its uuid), choices and custom_data for each it omits: bulk_import's INSERT … ON CONFLICT checks NOT NULL and the BEFORE INSERT choices trigger on the proposed row before it takes the update path, so a changed-keys-only item fails otherwise. The values written are the stored ones"
  - "[Phase 247] Every import item must have a version entry of its kind (22023 otherwise); a null entry means the external id must not exist, a timestamp means the row must exist with exactly that updated_at (OV007 otherwise)"
  - "[Phase 247] The import also refuses category_id, election_ids, constituency_ids and created_at keys (id columns bypass the external-id references); a JSON null elections/constituencies becomes election_ids/constituency_ids NULL (applies to all)"
  - "[Phase 247] admin_question_answers_fit treats a left-out key as the stored value and JSON null as no value, answers true when the change re-validates nothing (same early return as the trigger), and refuses a non-array or an unknown type with 22023"
requirements-completed: []
duration: 25min
completed: 2026-12-15
---

# Phase 247 Plan 07: Import commit RPC and read-only answer-fit check Summary

**Migration 00039 adds `admin_import_questions`, which commits an import in one transaction. That transaction checks permission and shapes, locks the rows, compares versions, stamps the project and then calls `bulk_import`. It also adds `admin_question_answers_fit`, a read-only STABLE check of whether stored answers fit a proposed type, choices or bounds. The answer guard and the fits check share one pair of private helpers. pgTAP 84 has 61 assertions: 58 were red before the migration and all 61 are green after it. The whole pgTAP suite passes (4148 tests), the schema copies are EQUAL to the migrated database, and `admin-questions` is 66/66 in the browser.**

## Performance
- Started at about 16:31Z and finished at about 16:58Z.
- 3 tasks, 3 task commits.

## Task Commits
1. **Task 1: pgTAP 84, written red first:** `352890cc6`
2. **Task 2: migration 00039, schema copies, manifest, types and gates:** `2dce4ca16`
3. **Task 3: targeted E2E:** `60dc895c4`

## Functions
- `private.question_change_rechecks_answers(old_type, old_choices, old_custom_data, new_type, new_choices, new_custom_data) → boolean` (sql IMMUTABLE). This is the trigger's early-return test: it is true when the type or choices change, or when the min/max bounds of a ranking or multiple-choice question change.
- `private.answer_fits_question_change(answer, old_type, old_choices, old_custom_data, new_type, new_choices, new_custom_data) → text` (plpgsql STABLE). It returns NULL when the answer fits and the reason otherwise. It runs `validate_answer_value` plus the multiple-choice "newly broken bounds" test.
- `public.validate_question_type_change()` now calls both helpers. The OV012 message format is unchanged.
- `public.admin_question_answers_fit(p_project_id uuid, p_questions jsonb) RETURNS TABLE (external_id text, fits boolean)`. It is plpgsql STABLE with invoker rights, and EXECUTE is granted to authenticated only.
  - Each element is `{external_id, type?, choices?, custom_data?}`. A key that is left out means "keep the stored value", and a JSON null means "no value".
  - It returns rows in the order they were submitted. An external id the project does not have gets no row.
  - A caller without `project.edit_questions` gets no row and no error.
  - A non-array input or an unknown type is refused with 22023.
- `public.admin_import_questions(p_project_id uuid, p_data jsonb, p_versions jsonb) RETURNS jsonb`. It is plpgsql VOLATILE with invoker rights, and EXECUTE is granted to authenticated only. It returns `bulk_import`'s counts for both collections.

### Refusals (all raised before the first write)
- **42501:** the caller lacks `project.edit_questions`. anon has no EXECUTE.
- **22023:** any of these shape problems:
  - `p_data` is NULL or not an object.
  - A collection other than `question_categories` or `questions` is present, or a collection is not an array.
  - An item is not an object with a non-empty text `external_id`.
  - An item has one of the keys `project_id`, `id`, `image`, `created_at`, `updated_at`, `category_id`, `election_ids` or `constituency_ids`.
  - A `category` is not exactly `{"external_id": text}`.
  - `elections` or `constituencies` is not an array (or null), or an array element is not `{"external_id": text}`.
  - `p_versions` is not an array of `{kind: category|question, external_id: text, updated_at: string|null}`.
  - A version is not a timestamp.
  - An item has no version entry.
- **OV007** (`admin_import_questions: <kind> <external_id> changed since the preview`): the check runs after `FOR UPDATE` locks on the project's categories and then its questions. It fires when:
  - the stored `updated_at` differs from the evidence, compared as `timestamptz`;
  - the evidence names a row the project does not have;
  - the evidence is null but the row exists.
- **Passed through from `bulk_import` and the triggers:** OV012, a missing choices list, and a category reference that only another project has. Each aborts the whole call.

## pgTAP 84
| Run | Result |
|-----|--------|
| Red (before 00039, `last 00038` gate ok) | exit 1: `Tests: 61 Failed: 58` (1-58). 59-61 are trigger-parity pins on the existing guard and pass by design |
| Green (`last 00039` gate ok) | exit 0, 61/61; whole suite `Files=92, Tests=4148, PASS` |

## Gates (exit codes)
| Gate | Exit |
|------|------|
| `yarn db:lint:sql` | 0 (the 3 foreign-key-index warnings were already there) |
| `yarn check:schema-equivalence` | 0, EQUAL (run twice) |
| `yarn db:types`, after a fresh reset | 0. Only the two functions are added |
| `assert:project-scoped-queries` / `assert:migrations-frozen` / `assert:rpc-nullability` / `assert:comment-hygiene` | 0 / 0 / 0 / 0 |
| `@openvaa/frontend check` | 0 (0 errors, 0 warnings) |
| `bulk_import` / `501-bulk-operations.sql` | untouched |

## E2E
- Run `247-07-admin-questions`: wrapper exit 0, not void.
- 68/68 tests passed, of which 66/66 are `admin-questions`. The delta against `246-full` is 0, and `project-pins` exited 0.
- No other project is affected: `validate_answers_jsonb` is untouched, and no route calls the new RPCs yet.
- Project test-count deltas for this plan are 0, and no title changed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Update items had to be completed with stored values**
- **Found during:** Task 2 design, confirmed on the database.
- **Issue:** `bulk_import` upserts with `INSERT … ON CONFLICT DO UPDATE`. Postgres checks NOT NULL (`type`, `category_id`) and fires the BEFORE INSERT `validate_question_choices` trigger on the proposed row before it takes the conflict path. So an item carrying only the changed keys (247-06's update shape) fails.
- **Fix:** for an item naming a stored question, the wrapper fills in the stored `type`, category (as its uuid, added after the caller's references have been validated), `choices` and `custom_data` when the item leaves them out. The values written are the stored ones. pgTAP test 44 asserts that every other column stays as stored.
- **Commit:** `2dce4ca16`

**2. [Rule 2 - Security] More refused keys and a version entry for every item**
- `category_id`, `election_ids`, `constituency_ids` and `created_at` are refused alongside the four keys the plan lists, because the id columns would bypass external-id references.
- Every item must have a version entry of its own kind.
- A JSON null for `elections` or `constituencies` is translated to the id column set to NULL. Without this, `bulk_import` would refuse a cleared scope list.

**3. [Rule 2 - Parity] A second shared helper**
- `private.question_change_rechecks_answers` holds the trigger's early-return test, so the fits check answers true exactly when the guard would not look at answers at all.

**4. [Rule 1 - Bug] NULL-unsafe reference test**
- `jsonb_typeof(x -> 'external_id') = 'string'` is NULL when the key is absent, so `NOT (…)` let `{"id": …}` through and it reached `bulk_import` as P0001. pgTAP test 23 caught it.
- Both reference tests now use `IS NOT DISTINCT FROM`.

**5. [Rule 3 - Blocking] Private helper grants**
- `check:schema-equivalence` found `anon` EXECUTE on the schema side only.
- The helpers are now granted to `anon, authenticated, service_role`, as in 00033.

**6. [Rule 2 - Gate blind spot] `assert:rpc-nullability` did not see the new function**
- Prettier fuses a two-column `RETURNS TABLE (…)` onto the declaration line, which the harvester did not parse, so the gate passed with the function undispositioned.
- The harvester now reads the fused form and fails closed on any declaration line naming `RETURNS TABLE` that it cannot parse.
- `RPC-NULLABILITY.md` has the derived entry and a hand-written section 6.
- Files outside the plan's list: `scripts/assert-rpc-return-nullability.mjs` and `packages/supabase-types/RPC-NULLABILITY.md`.

**7. [Plan text] Helper type parameters**
- The helpers take `public.question_type` rather than `text`, which matches `validate_answer_value` and needs no casts in the trigger.

**8. [Plan text] Single-file pgTAP runs include `00-helpers`**
- `create_test_data` is defined in `00-helpers`, so a single-file run of 84 also runs `00-helpers.test.sql`, as 246 did.

**9. [Orchestrator] STATE.md and ROADMAP.md**
- These are updated through `gsd-sdk query … --ws admin-content`, as the orchestrator asked. IO-05/06/07 stay unmarked because they span the phase.

## Notes for 247-08
- **Commit call:** `admin_import_questions(projectId, commit.items, commit.versions)`.
  - Pass every created external id with `updated_at: null`, including auto categories.
  - Pass the PostgREST `updated_at` strings unchanged.
  - Map OV007 to "stale, re-check" and OV012 to "answers invalidated".
- **Fits call:** call `admin_question_answers_fit` with the merged `{external_id, type, choices, custom_data}` of every update that changes type, choices or bounds. Rows with `fits: false` become `answersFit` and `refused_answers`.

## Known Stubs
None.

## Threat Flags
None beyond the register:
- **T-247-26/27:** 22023 on keys, references and collections, plus project stamping and the 42501 check.
- **T-247-28:** locks, then a `timestamptz` compare, with OV007 raised before any write.
- **T-247-29:** pgTAP test 37 (the all-or-nothing case).
- **T-247-30:** messages name only the kind and the external id, and the fits check returns only `external_id` and `fits`.
- **T-247-31:** the shared helpers, pgTAP 81 green, and parity tests 59-61.

## Self-Check: PASSED

- The migration, pgTAP 84 and both evidence files exist.
- Commits `352890cc6`, `2dce4ca16` and `60dc895c4` are in `git log` and on `origin/feat/admin-content-editing`.
