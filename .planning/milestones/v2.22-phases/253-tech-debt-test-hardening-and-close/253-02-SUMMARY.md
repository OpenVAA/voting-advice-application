---
phase: 253-tech-debt-test-hardening-and-close
plan: 02
subsystem: dev-seed (writer portrait pass, integration RLS guard)
tags: [dev-seed, portraits, rls, anon, integration-test, e2e]
requires: [253-01]
provides:
  - identity-based portrait assignment (only the candidates the write sent)
  - an anon RLS guard scoped to the suite's own nominations, failing on a role-control read error
affects: [every data-setup E2E project (the writer seeds them all), dev-seed integration tier]
tech-stack:
  added: []
  patterns: [select by prefix for a small request, then keep only the written external_ids in the selection's order]
key-files:
  created: []
  modified:
    - packages/dev-seed/src/writer.ts
    - packages/dev-seed/src/supabaseAdminClient.ts
    - packages/dev-seed/tests/writer.test.ts
    - packages/dev-seed/tests/integration/default-template.integration.test.ts
decisions:
  - The written-set filter lives in the writer (writtenExternalIds over bulkData.candidates); selectCandidatesForPortraitUpload keeps its signature, query and order, so the 'seed_'/'foo_' pins stay as they were
  - The selection still runs when the write sent no candidates (the pass-order pin depends on it); its result is then filtered to nothing
  - get_nominations returns no external_id, so the anon guard scopes by nomination id against a service-role read of the project's seed_ nominations
metrics:
  completed: 2026-12-14
  tasks: 3
  commits: 3
requirements-completed: [SC-1]
---

# Phase 253 Plan 02: dev-seed portrait identity and anon guard Summary

The portrait pass now gives portraits only to the candidates the current write sent, identified by their `external_id`s. A foreign candidate in the project neither gets a portrait nor shifts the others, whatever the prefix, including `e2e/base`'s empty one. The anon RLS guard asserts that both role-control reads returned no error, and it counts only the nominations this suite seeded.

## Commits

| Task | Commit | What |
|---|---|---|
| 1 (RED) | `dcdd00ad6` | Three cases in `writer.test.ts`: a foreign `aaa-foreign` that sorts first, with prefixes `'test-'` and `''`, and a write with no candidates |
| 1 (GREEN) | `7a4242ffc` | `write()` passes `writtenExternalIds(bulkData.candidates)` to `uploadPortraits`, which filters the selection before it indexes. TSDoc of both methods is updated, and the seven existing upload cases now write the candidates they select |
| 2 | `58060daa6` | The anon guard checks both role-control errors and is scoped to seed_ nomination ids |

## Task 1: portraits for the written candidates only

- **RED** (`yarn vitest run tests/writer.test.ts` at `dcdd00ad6`): 3 failed, 34 passed. Both foreign-row cases received `{ portraits: 3 }` instead of 2. The no-candidate case received `{ portraits: 3 }` instead of 0.
- **GREEN** (`7a4242ffc`): 37 of 37 passed. `aaa-foreign` gets no upload. `test-a` and `test-b` receive the bytes of portrait indexes 0 and 1. `updateCandidateImage` is called for `uuid-a` and `uuid-b` only.
- The seven existing upload cases had selected candidates without writing them, so under the new rule they uploaded nothing. Each of them now also sends `candidates: candidateRows(candidates)`, and their assertions are unchanged. The `'seed_'`, `'foo_'` and pass-order pins hold as before.
- On a clean database the output is unchanged. The query, its order and the `i % N` cycling are the same, and every selected row of a template write is a written row, so the filter removes nothing. The integration tier proves this with the stack up: `default-template.integration.test.ts` still counts 327 portraits and 327 non-null `image.path`s, and it ran rather than skipped. `yarn workspace @openvaa/dev-seed test:unit` reported 82 files and 1365 tests passed.

## Task 2: the anon guard

The guard now does three things:
- It destructures `error` from `anonClient.from('accounts')` and `readClient.from('accounts')`, and asserts each is null before it compares lengths.
- It reads the project's `seed_` nominations' ids as service_role and asserts that read's error is null. `get_nominations` returns no `external_id` (`packages/supabase-types` `get_nominations.Returns`), so the scope uses nomination ids.
- It counts `byType` over the anon rows whose `id` is in that set. The `?? 0` default and the `> 0` boundary stay.

Negative controls were run against HEAD's version (`old`) and the new one (`new`) with the stack up. Each was swapped into the working tree and not committed. The scripts are in the scratchpad.

| Control | old | new |
|---|---|---|
| (a) `SUPABASE_PUBLISHABLE_KEY=invalid` | The role control **passes** (data null, counted as 0). The test is rescued later, at `:430` `expect(error).toBeNull()` on `get_nominations` (PGRST301 "Expected 3 parts in JWT; got 1") | **red** at the role control: `anon accounts read error (role control): expected { code: 'PGRST301', … } to be null` (`:425`) |
| (b) Before the anon `it`, insert a confirmed foreign candidate `nc_foreign_cand` with a confirmed nomination `nc_foreign_nom` in a seed_ election and constituency, and delete the suite's own `seed_` candidate nominations | **green**, 3/3: the foreign nomination satisfies the candidate count | **red**: `anon-visible candidate nominations: expected 0 to be greater than 0` |

The first attempt at (b) inserted the foreign candidate unconfirmed. It is not anon-visible under the public rule (confirmed entity, confirmed nomination, open project), and both versions went red, so the control was invalid. It was redone with `confirmed: true` on both rows.

Restore: the `nc_foreign%` rows were deleted with psql (0 left), and `yarn db:seed:teardown` was run (0 `seed_` candidates or nominations left). The test file is back to the committed version. On the clean stack, the integration file ran all 3 tests and passed, and the dev-seed suite passed 82 files and 1365 tests. A final `yarn db:seed:teardown` was then run.

## Task 3: targeted E2E

The writer seeds every data-setup project, so every project is served. `perm-closed-project`'s dependency chain is all 139 projects, so one run covers them all:

| Run | Result | Covers |
|---|---|---|
| `253-02-perm-closed-project` (after the last code commit, `58060daa6`) | wrapper-exit 0, restore ok, no void marker. `e2e-evidence.mjs` reports total 1034, passed 1034, failed 0, flaky 0, skipped 0, didNotRun 0. Each test has one result | all 139 projects |

Against `252-final-2`, by (project, file, title) multiset: 139 projects in both. The only delta is the known +1 in invitation-landing (10 to 11, `a mailed link on the confirm page > when the page scripts fail to load, Continue posts the form itself and signs in`, from the 252 review fixes), so 1034 = 1033 + 1. cold-entry-dataroot has a delta of 0, because the review fix changed an assertion and added no test. Every other title is identical. The portrait-showing voter and contestant projects have the same counts and all passed. This plan adds no E2E test, so the phase's running sum stays at +1.

`yarn lint:check` exit 0 and `yarn format:check` clean.

## Deviations from Plan

1. **[Rule 3] Seven existing writer cases now write the candidates they select.** Under the new rule, a selected but unwritten row gets no portrait. Their assertions are unchanged.
2. **Run choice for Task 3.** The plan named `--project admin-access` plus each project outside its chain. 253-01 measured `perm-closed-project`'s dependency chain at all 139 projects (`253-01-perm-closed-project-2`), so one run covers every project. That is the fewest runs, as the plan's covering rule asks.
3. **Negative control (b) needed confirmed rows.** See Task 2. It is recorded and not committed.

## Branch check

After `git fetch` on 2026-12-14, `git log --cherry-pick --right-only HEAD...origin/<b>` over the four files was empty for feat/voter-production-readiness (`dab49d4ef`), feat/admin-content-editing (`e9d0aaefb`), akita-ship-wip (`cf200e601`) and feat/v2.18-contestant-production (`6c5d6bf6f`).

## Self-Check: PASSED

The four modified files exist. Commits dcdd00ad6, 7a4242ffc and 58060daa6 are in `git log`. `253-02-perm-closed-project` has wrapper-exit 0.
