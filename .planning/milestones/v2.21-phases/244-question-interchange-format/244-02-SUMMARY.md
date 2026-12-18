---
phase: 244-question-interchange-format
plan: 02
subsystem: supabase bulk_import / dev-seed permitted keys
tags: [bulk_import, migration, pgTAP, dev-seed, parity-test, IO-01]
requires:
  - "243-01: migration 00028_question_integrity_guards.sql on origin (7d66f39eb)"
  - "244-01: the interchange format and its bulk_import mapper"
provides:
  - "bulk_import scope link keys `elections` / `constituencies` on question_categories and questions items (migration 00029)"
  - "pgTAP 80-bulk-import-question-scope-links (25 assertions)"
  - "dev-seed BULK_IMPORT_LINK_KEYS, the fifth permitted-key source, with a two-directional SQL parity test"
  - "applied-gate.sh, the applied-version gate of every 244 stack hold"
affects: [244-04 (dev-seed loader, fan-out suppression), 247 (import commit through bulk_import)]
tech-stack:
  added: []
  patterns:
    - "Scope link block in bulk_import's item loop gated by `col_name = ANY (scope_link_collections)`, written before the upsert"
    - "Parseable array-literal declarations (`scope_link_keys`, `scope_link_collections`) read from disk by a dev-seed parity test"
    - "pgTAP per-assertion red at the old migration: every value pinned together with a scope fact"
key-files:
  created:
    - apps/supabase/supabase/migrations/00029_bulk_import_question_scope_links.sql
    - apps/supabase/supabase/tests/database/80-bulk-import-question-scope-links.test.sql
    - .planning/workstreams/admin-content/phases/244-question-interchange-format/scripts/applied-gate.sh
    - .planning/workstreams/admin-content/phases/244-question-interchange-format/evidence/ (applied versions, red, green-80, controls, full-pgtap, e2e)
  modified:
    - apps/supabase/supabase/schema/501-bulk-operations.sql
    - apps/supabase/supabase/migrations.manifest.json
    - packages/dev-seed/src/template/permittedKeys.ts
    - packages/dev-seed/src/template/linkSentinels.ts
    - packages/dev-seed/tests/template/permittedKeys.test.ts
    - packages/dev-seed/tests/template/strictRowTypes.type-test.ts
    - apps/docs/src/routes/(content)/developers-guide/backend/data-import-and-deletion/+page.md
decisions:
  - "Scope keys resolved in bulk_import's item loop, gated by scope_link_collections, not in _bulk_upsert_record's relationship CASE (that CASE maps a key to one uuid FK column; scopes are jsonb arrays)"
  - "Refusals are plain RAISE EXCEPTION (P0001) in the join keys' wording family, no OV code; OV013 stays free"
  - "Exact messages: `<key> must be a JSON array of references`; `<key> names a row that is not one of the item's project's <key>`; `<key> and <column> are given together`"
  - "BULK_IMPORT_LINK_KEYS declared in permittedKeys.ts (all four collections, join and scope keys); linkSentinels.ts derives ImportLinkKey from its join half with `import type` (no runtime cycle, so no re-export needed)"
  - "linkQuestionScopes and the `_elections` / `_constituencies` sentinel path unchanged; fan-out suppression and the both-forms refusal stay with 244-04"
  - "Migration 00029 and pgTAP 80, on top of 243's 00028 (manifest order 00028 then 00029)"
  - "The legacy `toBe(10)` count in the RELATIONSHIP_REFS parity test replaced by a non-empty assertion"
metrics:
  duration: "~2h50m (09:12-12:00 UTC), most of it waiting on the shared stack lock"
  completed: 2026-12-13
  tasks: 5
  commits: 3
---

# Phase 244 Plan 02: bulk_import question scope link keys Summary

`bulk_import` now resolves `elections` / `constituencies` references by external id on `question_categories` and `questions` items, inside the item's own project. It writes them to `election_ids` / `constituency_ids` in the import transaction and refuses non-arrays, foreign-project rows and ambiguous items. The change is migration `00029` with pgTAP `80`, and dev-seed's `BULK_IMPORT_LINK_KEYS` and its SQL parity test landed in the same commit.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | `d9d0d0518` (local `45f54bae0`, rebased twice before push) | `test(244-02): add failing pgTAP for bulk_import question scope link keys [db]` |
| 2-4 | `2431baf6d` (local `81437e236` before the push-time rebase) | `feat(244-02): bulk_import resolves question and category scope references by external id, migration 00029 [db] [package]` |
| 5 | `4b3de1e23` | `docs(244-02): targeted E2E evidence` |

The red commit stayed local until it was pushed together with the `[db] [package]` commit, so origin never held a red pgTAP file.

## 243's `00028` and rebases

- **Start check:** `00028_question_integrity_guards.sql` was on `origin/feat/admin-content-editing`, brought by `7d66f39eb` (`feat(243-01): question integrity guards …`). The tree was already up to date (HEAD `108c00ab2`), and the HEAD tree listed `00028` and no `00029`.
- **Pre-commit gate (Task 4 step 5):** `00028` still on origin. `git pull --rebase --autostash` brought 25 commits of 241 and 243 (`416d5cd53`..`c6cd115ea`), none under `apps/supabase/`, `packages/dev-seed/` or `packages/supabase-types/`. It applied cleanly with no conflict and no migration. `yarn assert:migrations-frozen` passed: 29 migrations, no VERSION GAP.
- **Push-time rebase:** origin had moved by `dc1fd0dee` (`docs(243): phase complete …`, `.planning` only). A clean `pull --rebase` followed, then the push. No rerun of step 6 was needed, because nothing under `apps/supabase/` or `packages/dev-seed/` changed.
- **Task 5 push:** a clean rebase over `83af47a1c` and 241-05 commits (frontend and `.planning`).

## Applied versions of every hold (`evidence/244-applied-versions.txt`)

| Time (UTC) | HEAD | Label | Applied | Verdict |
|---|---|---|---|---|
| 09:14:43 | 108c00ab2 | 02-gate-smoke | 00001 … 00028 | PASS |
| 09:17:23 | 108c00ab2 | 02-red | 00001 … 00028 | PASS |
| 10:00:41 | 45f54bae0 | 02-types | 00001 … 00028 00029 | PASS |
| 10:01:04 | 45f54bae0 | 02-green | 00001 … 00028 00029 | PASS |
| 10:01:24 | 45f54bae0 | 02-eq-mutated | 00001 … 00028 00029 | PASS |
| 10:07:43 | 45f54bae0 | 02-ctl-exists | 00001 … 00028 00029 | PASS |
| 10:08:03 | 45f54bae0 | 02-ctl-exists-restore | 00001 … 00028 00029 | PASS |
| 10:08:21 | 45f54bae0 | 02-eq-clean | 00001 … 00028 00029 | PASS |
| 11:03:19 | 45f54bae0 | 02-ctl-ambiguity | 00001 … 00028 00029 | PASS |
| 11:03:38 | 45f54bae0 | 02-ctl-ambiguity-restore | 00001 … 00028 00029 | PASS |
| 11:03:54 | 45f54bae0 | 02-full-pgtap | 00001 … 00028 00029 | PASS |
| 11:07:12 | 45f54bae0 | 02-eq-final | 00001 … 00028 00029 | PASS |
| 11:08:30 | 9d387dbda | 02-full-pgtap-rebased | 00001 … 00028 00029 | PASS |
| 11:10:20 | 2431baf6d | 02-e2e-voter-journey | 00001 … 00028 00029 | PASS |
| 11:14:07 | 2431baf6d | 02-e2e-contestant-journey | 00001 … 00028 00029 | PASS |
| 11:21:48 | 2431baf6d | 02-e2e-perm-2e-asymmetric | 00001 … 00028 00029 | PASS |
| 11:39:52 | 2431baf6d | 02-e2e-perm-not-located-2e2cg | 00001 … 00028 00029 | PASS |

`00001 … 00028` stands for all 28 versions, `00001` to `00028`, in order. The file holds the full lists. The `with-00029` holds ran while `00029` was uncommitted in the working tree, which the gate compares against.

## pgTAP

- **Red (before 00029, `02-red`):** `Failed 25/25 subtests`, no `Bad plan`, no abort. Every cell fails for the reason it names: the keys are unknown columns (42703), or an assertion's paired scope fact is NULL (`evidence/244-02-red.txt`).
- **Green (80 with 00-helpers, `02-green`):** hold exit 0, `Files=2, Tests=34`, `Result: PASS` (`evidence/244-02-green-80.txt`).
- **Full suite, `02-full-pgtap`:** hold exit 0, `Files=88, Tests=3981`, `Result: PASS`.
- **Full suite on the rebased, committed tree, `02-full-pgtap-rebased`:** hold exit 0, `Files=88, Tests=3981, 14 wallclock secs`, `Result: PASS` (`evidence/244-02-full-pgtap.txt`).

## db:types and db:lint:sql (`02-types` hold, exit 0)

- `yarn db:lint:sql` exits 0 with `Summary: 0 error(s), 3 warning(s)`. The warnings are the existing foreign-key index notes.
- `yarn db:types` changed nothing related to this plan. The `bulk_import` signature is unchanged and no type of `00029` appears in the diff. `git diff --quiet -- packages/supabase-types` still exited 1, but the diff only **removes** the pgTAP fixture functions (`create_test_data`, `test_id`, `set_test_user`, `reset_role`, `invitation_link_witness*`, `test_*`). **Cause:** the committed `database.ts` was generated against a database that held the pgTAP helpers, already at `9618af11d` (242) and `7d66f39eb` (243). A freshly reset database does not hold them, so its generated types lack them. Nothing of it was committed; the file was restored with `git checkout`. This is a deferred, pre-existing condition, outside this plan's scope.

## Negative controls (`evidence/244-02-controls.md`)

- **`exists`** (same-project EXISTS term dropped, psql in the `02-ctl-exists` hold): `Failed 3/25`, exactly the foreign-uuid cells 14, 15 (service role) and 24 (`admin_a`), each `caught: no exception`. Restore gate PASS in the same hold.
- **`ambiguity`** (the "given together" check dropped): `Failed 2/25`, exactly cells 16 and 17. Restore gate PASS in the same hold.
- **Schema equivalence:** a one-character change in `bulk_import`'s body in `schema/501` gave `eq-mutated exit=1`, `DIFFERENT … bulk_import(jsonb)`. After restoring the file (`cmp exit=0`), `eq-clean exit=0` gave `EQUAL`. `02-eq-final` exited 0 (`EQUAL`).
- **Parity:** removing `'constituencies'` from `BULK_IMPORT_LINK_KEYS.questions` failed 3 tests, the parity test among them (`questions: expected [ 'elections' ] to deeply equal [ 'elections', 'constituencies' ]`). After the restore, 37/37 pass.

## Gates

`yarn typecheck` (25/25 tasks), `yarn typecheck:tests`, `yarn assert:comment-hygiene` (0 violations), `yarn assert:rpc-nullability` (0 violations), `yarn assert:migrations-frozen` (29 migrations), `yarn workspace @openvaa/dev-seed test:unit` (77 files, 1288 tests), dev-seed `lint` (0 errors, 15 existing warnings), `prettier --check` on every touched file, and `yarn check:schema-equivalence` in a hold. All exit 0. The strict-row type test has the legality rows for `elections: [{ external_id }]` on `QuestionsFixedRow` / `QuestionCategoriesFixedRow`, plus `@ts-expect-error` controls for a bare string and for the key on a `candidates` row. They type-check clean, so every directive is used.

## `bulkImport` forwarding check (`supabaseAdminClient.ts`, unchanged)

- Keys not starting with `_` that are not in the strip sets go through `resolveFieldName` unchanged. `PROPERTY_MAP` / `COLUMN_MAP` have no `elections` or `constituencies` entry, so both keys keep their names.
- `COLLECTION_NON_COLUMNS` holds bare `constituencies` only on `constituency_groups` (with `constituencyGroups` / `constituency_groups` on `elections`). A question's `constituencies` is therefore forwarded, not stripped.
- The `{ externalId }` → `{ external_id }` conversion applies only to top-level non-array objects. A scope key's array of `{ external_id }` references is forwarded as written.

## Targeted E2E (`evidence/244-02-e2e.md`), at `2431baf6d`, baseline `243-full` (`/home/user/wt-243/tests/e2e-runs/243-full`)

| Project | Wrapper exit | Whole run | Project | Baseline | Delta | Titles |
|---|---|---|---|---|---|---|
| voter-journey | 0 | 5/5 (3 projects) | 3 | 3 | 0 | equal |
| contestant-journey | 0 | 7/7 (5 projects) | 3 | 3 | 0 | equal |
| perm-2e-asymmetric | 0 | 397/397 (37 projects) | 1 | 1 | 0 | equal |
| perm-not-located-2e2cg | 0 | 422/422 (52 projects) | 5 | 5 | 0 | equal |

Each run's whole dependency closure had a delta of 0 and equal titles in every project. There were 0 failed, 0 flaky, 0 skipped, 0 did-not-run and no void runs.

## Deviations from Plan

- **[Rule 3 - Blocking] Re-run of the green hold:** the first `02-green` hold command was killed by the 30-minute background limit while still **waiting** for the lock, before it acquired the lock (no gate line, no run). It was started again with a longer timeout and passed. Nothing ran in the killed attempt.
- **Hold order:** the queued holds acquired the shared lock in a different order than the task order. `02-types` and `02-eq-mutated` ran before `02-green` finished its turn. Each hold resets and gates on its own, so no result depends on the order.
- **Schema-equivalence control mutation inside the hold:** the one-character change was made and restored inside the `02-eq-mutated` hold, so the mutated file existed only while that hold held the lock. `cmp` confirmed the restore.
- **`db:types` diff:** see above. It was found and recorded, and nothing of it was committed.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: apps/supabase/supabase/migrations/00029_bulk_import_question_scope_links.sql
- FOUND: apps/supabase/supabase/tests/database/80-bulk-import-question-scope-links.test.sql
- FOUND: .planning/workstreams/admin-content/phases/244-question-interchange-format/scripts/applied-gate.sh
- FOUND: evidence files (applied-versions, red, green-80, controls, full-pgtap, e2e)
- FOUND on origin: d9d0d0518, 2431baf6d, 4b3de1e23
