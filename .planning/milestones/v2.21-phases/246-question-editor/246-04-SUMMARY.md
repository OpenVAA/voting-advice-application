---
phase: 246-question-editor
plan: 04
subsystem: supabase question order, admin writer
tags: [ordering, fractional-keys, migration, pgtap, rpc, tdd]
requires: [246-01, 246-02, 246-03]
provides:
  - "question and question-category sort_order as double precision (migration 00037)"
  - "public.admin_reorder_questions(p_project_id uuid, p_order jsonb, p_keys jsonb): writes only moved rows; 22023 key-shape refusals; OV013 for a changed set or a resulting order that is not the arrangement"
  - "category-first get_questions"
  - "SupabaseAdminWriter.reorderQuestions with per-sibling-list diffToMoves and one OV013 retry; createQuestionCategory with keyBetween"
affects: [246-05, 246-07, 246-15, 247]
tech-stack:
  added: []
  patterns: ["arrangement + moved-keys RPC payload with a resulting-order stale check", "writer reads stored keys, diffs per sibling list, retries once on OV013"]
key-files:
  created:
    - apps/supabase/supabase/migrations/00037_question_order_keys.sql
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-04-db.md
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-04-e2e.md
  modified:
    - apps/supabase/supabase/tests/database/83-admin-reorder-questions.test.sql
    - apps/supabase/supabase/schema/103-questions.sql
    - apps/supabase/supabase/schema/505-question-rpcs.sql
    - apps/supabase/supabase/migrations.manifest.json
    - packages/supabase-types/src/database.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
    - .claude/skills/database/rls-policy-map.md
decisions:
  - "Migration 00037 is headed WHAT IT CHANGES (a README-sanctioned form), not WHAT IT ADDS, because it alters two columns and replaces a function"
  - "get_questions joins question_categories with LEFT JOIN, so a question whose category the caller cannot read keeps its row and sorts last instead of being dropped"
  - "The writer sends no question keys for a category the arrangement names twice, so that case stays OV013/stale as in 245 rather than turning into 22023/invalid through duplicate keys"
  - "createQuestionCategory answers failure, reported as ('question_categories.insert', 'key'), when keyBetween finds no key after the last one (only possible at the edge of double range)"
metrics:
  duration: ~50 min
  completed: 2026-12-14
  tasks: 3
  files: 13
---

# Phase 246 Plan 04: Question order keys Summary

Question and category `sort_order` are now `double precision` (migration **00037**). `admin_reorder_questions(p_project_id, p_order, p_keys)` takes the whole arrangement plus the new keys of only the rows that move. It writes exactly those rows and refuses a stale or inconsistent call with OV013. `get_questions` orders questions by their category first. The admin writer reads the stored keys, diffs each sibling list with `diffToMoves`, and retries once on OV013. New categories are placed with `keyBetween`. Moving one question or one category now writes one row.

## Task 1: pgTAP 83 rewritten for keys, RED at 00036 (`0a631b977`)

- **The file:** `plan (44)`. It adds `pg_temp.keylist`, `pg_temp.keys`, `pg_temp.categories_by_key`, `pg_temp.questions_by_key` and `pg_temp.key_equals`. `reorder_as` now takes `(user, order, keys)`, and every call is guarded by `to_regprocedure('…(uuid,jsonb,jsonb)')`.
- **Cell counts:** 13 cells check 22023, 10 check OV013 (7 for the set, 3 for the resulting order), and 4 check 42501. The column types, the dropped old signature, one-move-one-row, relative order after a reversal, and the category-first read are also pinned. The five MANAGE-05 cells are unchanged.
- **RED** (`246-04-red-00036.txt`): 38 of 44 failed. The 6 that passed are the `elections` integer cell and the five MANAGE-05 cells. There was no "Bad plan". The gate line is `red last:00036 … verdict=ok`.

## Task 2: schema, migration, apply, types, gates (BLOCKING; committed with Task 3)

- **`103`:** both columns are `sort_order double precision`. The questions comment now reads "within its category".
- **`505`:** the new reorder function and its comment box, an updated header index line, and category-first `get_questions` (a LEFT JOIN on `question_categories` ordered by `qc.sort_order NULLS LAST, qc.id, q.sort_order NULLS LAST, q.id`).
- **The function's checks:**
  - **22023 key shape:** an object with two arrays, `{id: string, sort_order: number}` elements, uuid and `double precision` casts with 22P02/22003 re-raised as 22023, ids unique per list and named in `p_order` in the right role.
  - **OV013 set check:** the 00036 check, verbatim.
  - **OV013 resulting order:** `COALESCE(new, stored)` keys ranked by `row_number() OVER ([PARTITION BY category_id] ORDER BY k NULLS LAST, id)` must match the ordinal positions in `p_order`.
  - **Writes:** each table counts the rows whose stored key `IS DISTINCT FROM` the new key, updates them, and compares `ROW_COUNT` (a shortfall is 42501).
- **Migration 00037:** two `ALTER COLUMN … TYPE double precision`, `DROP FUNCTION public.admin_reorder_questions (uuid, jsonb)`, then `get_questions` and the new function copied byte-for-byte from 505, with REVOKE and GRANT. The manifest line carries sha256 `3fe8eaaa…deb8`.
- **Cast audit:** none needed. `bulk_import` writes numbers as literal text. The `::integer` casts in 506 are on nominations.
- **Gates:**
  - green-apply-r2: 00-helpers and 80-83 PASS, `Files=5, Tests=156`.
  - types: one line changed, `p_keys: Json`.
  - `db:lint:sql` exits 0. The 3 warnings are pre-existing unindexed-FK advisories.
  - `check:schema-equivalence` is EQUAL.
  - `assert:migrations-frozen` exits 0 with 37 migrations.
  - `assert:rpc-nullability` exits 0. It covers `RETURNS TABLE` RPCs only.
  - task2-verify: `last:00037 verdict=ok`.
- **Negative controls:**

  | Control | Mutation | Cells that turned red |
  |---------|----------|-----------------------|
  | (a) | no resulting-order check | 29-31 |
  | (b) | no `IS DISTINCT FROM` | 33 |
  | (c) | flat `get_questions` | 37-38 |
  | (d) | no `p_keys` shape checks | 12-14 and 17, then a cascade into 18-31 |
  | (e) | no `ROW_COUNT` check | 39 |

  A one-space drift inside the body in `schema/505` made the equivalence check say DIFFERENT (exit 1). After the revert it said EQUAL (exit 0).

## Task 3: writer, skills, commit, E2E (RED `0780c0c80`, GREEN `37cbcc5e2`, evidence `43d553a16`)

- **RED:** 8 new `reorderQuestions` cases failed:
  - sends `p_keys`, with the read columns and order;
  - one question key;
  - one category key;
  - two keys for a reversal of three categories;
  - an unmatched list goes unkeyed and answers `stale` after 2 calls;
  - unmatched categories send no category keys;
  - OV013 triggers a re-read and the second call answers `saved`;
  - a failed key read answers `failure` with no RPC call and logs the code only.
- **GREEN:**
  - `#readOrderKeys()` reads `id, sort_order` and `id, category_id, sort_order` with `fetchAllRows`, `scopedFrom` and the stored ordering.
  - The module-level `orderKeyMoves` and `sameIds` handle the per-list diff.
  - A two-attempt loop retries on `questionSetChanged`.
  - `createQuestionCategory` uses `keyBetween(last, undefined)`.
  - One more case was added for a category the arrangement names twice. 110 of 110 writer tests pass.
- **Skills:**
  - `schema-reference.md`: the two column lines, the "Question order" paragraph rewritten (`running across the whole project` count 0), and the function row.
  - `rls-policy-map.md`: the signature and the row-count wording.
  - `SKILL.md`: the OV013 and row-count notes, plus a changelog entry with measurements (91 files, 4074 planned, `Files=91, Tests=4083`, 37/37 migrations).
- **Gates, all exit 0:**
  - `yarn typecheck`
  - `yarn workspace @openvaa/frontend check` (2808 files, 0 errors, 0 warnings)
  - frontend `test:unit` (482 files, 13196 passed)
  - `assert:project-scoped-queries`
  - `assert:comment-hygiene`
  - eslint and prettier on the touched files
  - full pgTAP: `full-pgtap last:00037 verdict=ok`, `Files=91, Tests=4083`, PASS
- **Before commit:** `git fetch` showed no other `00037_*` on origin.

## Targeted E2E (HEAD `37cbcc5e2`, baseline 245-full)

| Project | Project total / passed | Wrapper total | Delta | ADDED / REMOVED |
|---------|------------------------|---------------|-------|-----------------|
| admin-questions | 42 / 42 | 44 | 0 | none |
| voter-journey | 3 / 3 | 5 | 0 | none |
| contestant-journey | 3 / 3 | 7 | 0 | none |
| cold-entry-dataroot | 3 / 3 | 5 | 0 | none |
| cold-entry-dataroot-contestant | 1 / 1 | 5 | 0 | none |
| voter-journey-mobile | 1 / 1 | 3 | 0 | none |
| voter-results-redraw | 5 / 5 | 7 | 0 | none |

- Every wrapper exited 0.
- No run is void.
- Every applied-versions line is `00001…00037 verdict=OK`.
- `project-pins.mjs` exited 0 for every run.

Evidence: `evidence/246-04-e2e.md`.

## Commits

- `0a631b977` test(246-04): failing order-key reorder pgTAP [db]
- `0780c0c80` test(246-04): failing writer key tests
- `37cbcc5e2` feat(246-04): fractional question order keys — reorder writes only moved rows, category-first get_questions, migration 00037 [db] [package]
- `43d553a16` docs(246-04): targeted E2E evidence

## Deviations from Plan

1. **[Rule 1 - Test bug] Exact-key cell compared text.** The first green hold failed cell 32. The local database runs with `extra_float_digits = 0`, so `sort_order::text` printed `0.3`. The cell now compares doubles through `pg_temp.key_equals('Q2B', '0.30000000000000004')`, which is false for 0.3. This was fixed after the RED commit and is committed in `37cbcc5e2`.
2. **[Rule 2 - Control coverage] The one-category cell also sends CA's unchanged key 0.**
   - **Why:** control (b), removing `IS DISTINCT FROM`, had no cell to turn red. Every one-move cell sent only the moved key.
   - **Change:** cell 33 now asserts that a key equal to the stored one writes nothing. The description says so.
   - **Commit:** made after the RED commit, committed in `37cbcc5e2`.
3. **[Rule 1 - Bug] A category named twice in the arrangement.** Without a guard, the writer would emit duplicate question keys, and the RPC would answer 22023 (`invalid`). 245's contract answers OV013 (`stale`). The writer now skips question keys for a repeated category, covered by a unit case.
4. **The createQuestionCategory 4.5 → 5.5 case was not RED.** `max + 1` gives the same value as `keyBetween(4.5)`. The change is still visible in `git diff`: the `max + 1` line is removed and `keyBetween` is used.
5. **Migration header is `WHAT IT CHANGES.`** rather than the plan's `WHAT IT ADDS`. Both forms are allowed by `apps/supabase/README.md`. "CHANGES" describes a column-type change and a function replacement.
6. **Control (d) cascades.** With the shape checks removed, the string key `"5"` is parsed and written, so cells 18-31 also go red from the changed state. Cell 15 (categories is an object) stays green because `jsonb_array_elements` raises 22023 itself. The named key cells (12-14, 17) all turned red.

No check written by an earlier plan was reused, so the 246-01 key-comparison defect did not recur.

## TDD Gate Compliance

- **pgTAP:** `test(246-04)` `0a631b977` comes before `feat(246-04)` `37cbcc5e2`.
- **Writer:** `test(246-04)` `0780c0c80` comes before `feat(246-04)` `37cbcc5e2`.
- **Refactor:** no refactor commit was needed.

## Known Stubs

None.

## Threat Flags

None. The plan's threat register covers T-246-11 to T-246-16:

- **T-246-11:** the gate comes first, the function is INVOKER, EXECUTE is revoked, and the role matrix is pinned.
- **T-246-12:** the 22023 cells, plus control (d).
- **T-246-13:** row locks, the set check and the resulting-order check, plus control (a).
- **T-246-14:** the `ROW_COUNT` check, plus control (e).
- **T-246-15:** `search_path = ''` and `db:lint:sql`.
- **T-246-16:** the category-first cell, plus control (c), plus six green reader projects.

No new endpoint or trust boundary was added beyond the replaced RPC.

## Self-Check: PASSED

- The commits `0a631b977`, `0780c0c80`, `37cbcc5e2` and `43d553a16` are all present in `git log`.
- `00037_question_order_keys.sql`, `246-04-db.md` and `246-04-e2e.md` exist on disk.
