---
phase: 242-draft-questions-and-categories
plan: 01
subsystem: database
tags: [supabase, postgres, rls, pgtap, migration, drafts, refusal-codes]
requires: []
provides:
  - "draft boolean NOT NULL DEFAULT false, last column, on public.question_categories and public.questions"
  - "private.question_category_is_draft(uuid) and private.question_is_draft(uuid, uuid), SECURITY DEFINER, search_path ''"
  - "the four question/category read policies with a draft term and an authenticated project.edit_questions arm"
  - "get_questions excludes drafts and questions of draft categories for every caller"
  - "validate_answers_jsonb refuses OV011 for every writer; unchanged stored answers kept"
  - "migration 00027_question_drafts.sql and its manifest line"
  - "SQLSTATE OV011"
affects: [242-03, 243, 244, 248]
tech-stack:
  added: []
  patterns:
    - "A per-assertion-red pgTAP file before a column exists: the flag is read only as to_jsonb(row) ->> 'draft', written only inside lives_ok/throws_ok, and every unchanged fact paired with a draft fact in the same is()"
    - "A trigger refusal asked through a definer helper before the trigger's RLS-scoped lookup, so every writer meets the same SQLSTATE"
key-files:
  created:
    - apps/supabase/supabase/tests/database/78-question-drafts.test.sql
    - apps/supabase/supabase/migrations/00027_question_drafts.sql
  modified:
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - apps/supabase/supabase/tests/database/22-content-policies.test.sql
    - apps/supabase/supabase/schema/103-questions.sql
    - apps/supabase/supabase/schema/105-answers.sql
    - apps/supabase/supabase/schema/301-auth-functions.sql
    - apps/supabase/supabase/schema/302-rls.sql
    - apps/supabase/supabase/schema/505-question-rpcs.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/scripts/lint-schema.mjs
    - packages/supabase-types/src/database.ts
    - packages/dev-seed/src/template/permittedKeys.ts
    - .agents/code-review-checklist.md
key-decisions:
  - "Draft RLS through the category uses private.question_category_is_draft(uuid), a SECURITY DEFINER helper, not an inline EXISTS; deny by default (unknown id = draft)"
  - "The answer refusal is OV011 'Question <id> is a draft and takes no answers', asked through private.question_is_draft(uuid, uuid) before the RLS-scoped lookup; false for an unknown id keeps 'Question % not found in project'"
  - "lint-schema.mjs check 9001 gains SAME_PERMISSION_ALLOW entries for questions and question_categories on project.edit_questions (operator-accepted); seen failing first"
  - "The migration GRANTs EXECUTE on the two helpers to anon, authenticated and service_role explicitly (precedent: 00021's private.requested_name_key), mirroring the schema's GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private; schema/ itself adds no GRANT. Schema equivalence is EQUAL with it"
  - "The checklist line landed in the schema commit; the database-skill listings in 242-03"
  - "Names: migration 00027_question_drafts.sql, pgTAP 78-question-drafts.test.sql, prefix 'DRAFT: '"
requirements-completed: [MODEL-01, MODEL-02, MODEL-03, MODEL-04]
duration: 2h30min
completed: 2026-12-12
---

# Phase 242 Plan 01: Draft questions and categories in the database Summary

**`questions` and `question_categories` carry `draft`; drafts and every question of a draft category are invisible to anon, entity grantees and other projects' administrators, absent from `get_questions` for everyone, readable directly by `project.edit_questions` holders, and refuse answers with OV011 while stored answers survive. Migration `00027`, pgTAP `78` (41 assertions), all green; full pgTAP 86 files / 3920 tests PASS.**

## Commits

| Commit | What |
|---|---|
| `c556a8684` | `test(242-01): add failing pgTAP for draft questions and categories [db]` — 78, 07, 22 (+ red evidence) |
| `9618af11d` | `feat(242-01): draft questions and categories, hidden from non-editors and get_questions, answers refused, migration 00027 [db] [package]` — schema, migration, manifest, lint list, types, dev-seed, checklist |

## TDD record

**Red at 00026** (`evidence/242-01-red-00026.txt`): `Failed 41/41 subtests`, no `Bad plan`.

**Structural red at 00026** (`evidence/242-01-red-00026-structural.txt`), no `Bad plan`:
- `07`: `Failed 2/51` — test 26 (`private.question_is_draft` hardening) and test 33 (the eleven-helper census `'11/0/11'`) only
- `22`: `Failed 1/73` — test 35 (the four question read policies test `draft`, only the two authenticated ones admit `project.edit_questions`) only

**Green at 00027:** 78 `ok` (41/41); 07 51/51 and 22 73/73 in the full run.

**Full pgTAP on a freshly reset database:** `Files=86, Tests=3920 … Result: PASS` (07, 11, 22, 25, 29, 30, 60 included; `25-matrix-conformance` needed no change, A3 held).

Note on subset runs: `supabase test db <files>` does not mount `tests/fixtures`, so `00z-invitation-link-witness` cannot install the witness in a subset run and `07` test 24 (the service-role definer census, which expects the two witness functions) reads red in a subset run on a freshly reset database. It is green in the full suite; unrelated to this change.

## Lint 9001, seen failing first

Before the allow-list entries (`yarn db:lint:sql`, exit 1):

```
[ERROR] Read/write permission separation (9001):
  - public.question_categories: read and write permission sets intersect on 'project.edit_questions'
  - public.questions: read and write permission sets intersect on 'project.edit_questions'
Summary: 2 error(s), 3 warning(s)
```

After: `Summary: 0 error(s), 3 warning(s)`, exit 0 (the three FK-index warnings are pre-existing).

## Negative controls (each applied with psql to the local database only, each restored, then 78 re-run green)

| Mutation | 78 result |
|---|---|
| drop `NOT private.question_category_is_draft (category_id)` from `authenticated_select_questions` | `Failed 3/41`: candidate_a's, organization_a's and admin_b's QIC cells |
| drop the `project.edit_questions` arm from `authenticated_select_question_categories` | `Failed 4/41`: the editor's and admin_a's QCD and QIC cells |
| drop the OV011 check from `validate_answers_jsonb` | `Failed 5/41`: all five refusal cells |
| drop `AND NOT q.draft` from `get_questions` | `Failed 3/41`: editor's and admin_a's get_questions cells and admin-equals-anon |
| restored | `Result: PASS` |

**Equivalence control:** `AND NOT qc.draft` → `AND NOT  qc.draft` in `schema/505` → `yarn check:schema-equivalence` exit 1 (`DIFFERENT`, the diff names `+          AND NOT  qc.draft`); restored byte-for-byte from a copy, the same content had just reported `EQUAL` with exit 0 (two runs).

## Gates

| Gate | Result |
|---|---|
| full `yarn workspace @openvaa/supabase test:db` (fresh reset) | PASS, 86 files, 3920 tests |
| `yarn db:lint:sql` | exit 0 |
| `yarn check:schema-equivalence` | exit 0, `EQUAL` (census 76 tables, 111 policies, 219 functions, 801 grants, 92 triggers each side) |
| `yarn assert:migrations-frozen` | exit 0, 27 migrations in the manifest |
| `yarn assert:comment-hygiene` | exit 0 |
| `yarn assert:rpc-nullability` | exit 0 |
| `yarn typecheck` | 25/25 tasks with `turbo run typecheck --env-mode=loose`; plain `yarn typecheck` fails only `@openvaa/supabase#typecheck`, because turbo's strict env mode strips `DENO_CERT` and Deno cannot verify the proxy's certificate fetching npm metadata (`invalid peer certificate: UnknownIssuer`). `yarn workspace @openvaa/supabase typecheck` run directly passes. Environment, not code |
| `yarn typecheck:tests` | exit 0 |
| `yarn workspace @openvaa/dev-seed test:unit` / `lint` | exit 0 / exit 0 |
| `prettier --check` on every touched file | clean |
| local database version | `00027` |
| policies with `draft` in their SELECT qual on the two tables | 4 |

## Code-review checklist disposition (Supabase Backend)

- Common columns on content tables: no new table; `draft` added last with a comment (pass)
- No per-row publication column: amended in the same commit to name `draft` as the one editorial exception (pass)
- RLS asks authority through `user_can` and visibility through named helpers: the category term goes through `private.question_category_is_draft` (pass)
- Refusal codes: `OV011` is the next free code, constant-shape message, asserted with `throws_ok(…, 'OV011', <exact message>)`; not added to the frontend's `REFUSAL_CODES` (the Contestant App never shows a draft question; Phase 248's stale-page case) (pass, deliberate)
- Migration discipline: one appended migration, WHAT IT ADDS / CHANGES / LEAVES, bodies copied from the formatted `schema/`, no transaction boundaries, manifest line, equivalence EQUAL, frozen check green (pass)
- Types regenerated and committed with the schema change (pass)
- Definer helpers: `private`, `search_path = ''`, boolean answers only; hardening pinned in `07` (pass)

## Deviations

1. **[Rule 3 - Blocking] The local database was at a foreign `00027`.** At start the shared database had `00027_unique_question_choice_ids` applied (from the `feat/voiceover-tests` worktree). A `yarn db:reset` (under the stack lock) brought it to this branch's `00026` before the red run. Recorded in `evidence/242-03-v2.20-recheck.md`.
2. **Migration GRANT.** The plan's interface said "no GRANT or REVOKE"; the migration carries `GRANT EXECUTE … TO anon, authenticated, service_role` for the two helpers because `schema/301`'s `GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private` (which reaches them in `schema/`) is not re-run by a migration. Precedent `00021`. Equivalence is EQUAL.
3. Task 2 was done in one pass (all schema edits, then one reset) rather than the tracer's two resets; every gate and control the plan names was still run.

## Targeted E2E (Task 3)

Six projects, each green, none void, all deltas 0 against `240-full` (the last full run on record, which already contains 242's code): voter-journey 5/5, contestant-journey 7/7, perm-candidate-editing 826/826, cold-entry-dataroot 5/5, cold-entry-dataroot-contestant 5/5, admin-contestants 49/49 (run totals, setup dependencies included; failed/flaky/skipped/didNotRun 0 each). Details, HEADs and per-project reconciliation: `evidence/242-01-e2e.md`.
