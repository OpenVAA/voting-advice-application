---
phase: 244-question-interchange-format
plan: 04
subsystem: dev-seed / question interchange loading
tags: [dev-seed, interchange, csv, bulk_import, scope, IO-01]
requires:
  - "244-01: parseQuestionInterchange, toBulkImportItems, the shared fixture, the stored-row types"
  - "244-02: bulk_import resolves elections / constituencies on question items (00029), BULK_IMPORT_LINK_KEYS, applied-gate.sh"
  - "244-03: readCsv / writeCsv and flattenQuestionTable / unflattenQuestionTable from the package root"
provides:
  - "packages/dev-seed/src/interchange/templateFromQuestionInterchange.ts: interchange document -> dev-seed Template, prefix-aware"
  - "resolveTemplate(arg, builtIns, options?: { externalIdPrefix }): .json envelope detection, .csv table form"
  - "SCOPE_KEY_CONFLICTS (permittedKeys.ts) and Pass 0's one-writer-per-scope refusal"
  - "attachSentinels: a category's bare elections link key, [] included, suppresses the _elections fan-out"
  - "compile-time enum and stored-row parity (tests/interchange/interchangeTypeParity.type-test.ts)"
  - "live-database integration test of the shared fixture (tests/integration/interchange.integration.test.ts)"
affects: [247 (import/export shares the format and the stored-row types), dev-seed users loading question files]
tech-stack:
  added: []
  patterns:
    - "A loader that bakes the external-id prefix into references takes the prefix as an input, not as a post-resolution override"
    - "Scope-key conflict pairs derived from LINK_SENTINELS' jsonb rules and checked against BULK_IMPORT_LINK_KEYS at module load"
key-files:
  created:
    - packages/dev-seed/src/interchange/templateFromQuestionInterchange.ts
    - packages/dev-seed/tests/interchange/templateFromQuestionInterchange.test.ts
    - packages/dev-seed/tests/interchange/interchangeTypeParity.type-test.ts
    - packages/dev-seed/tests/integration/interchange.integration.test.ts
    - .planning/workstreams/admin-content/phases/244-question-interchange-format/evidence/244-04-integration.txt
    - .planning/workstreams/admin-content/phases/244-question-interchange-format/evidence/244-04-e2e.md
  modified:
    - packages/dev-seed/src/template/permittedKeys.ts
    - packages/dev-seed/src/assertKnownRowProps.ts
    - packages/dev-seed/src/pipeline.ts
    - packages/dev-seed/src/cli/resolve-template.ts
    - packages/dev-seed/src/cli/seed.ts
    - packages/dev-seed/src/cli/help.ts
    - packages/dev-seed/README.md
    - packages/dev-seed/tests/pipeline.test.ts
    - packages/dev-seed/tests/assertKnownRowProps.test.ts
    - packages/dev-seed/tests/cli/resolve-template.test.ts
    - .planning/workstreams/admin-content/phases/244-question-interchange-format/evidence/244-applied-versions.txt
decisions:
  - "Presence of a bare link key suppresses the category fan-out, [] included; sentinel forms keep the non-empty rule"
  - "Suppression keys derived from BULK_IMPORT_LINK_KEYS and SCOPE_KEY_CONFLICTS (itself from LINK_SENTINELS), never hand-written; the stale 'phantom' comment rewritten"
  - "Pass 0 refuses a scope link key beside its sentinel form or its id column (camel forms included), on question_categories and questions"
  - "Loading goes through --template <path> (.json envelope detection, .csv); no new flag; resolveTemplate's two-argument form still works"
  - "Default prefix of an interchange file is seed_ unless --external-id-prefix is given; template.externalIdPrefix equals the prefix baked into references"
  - "draft written as the file states it (absent = published); new-rows-as-drafts is Phase 247's import policy"
  - "linkQuestionScopes and the _elections path stay; the default template's operation budget is untouched"
metrics:
  duration: "~1 h 55 min (12:30-14:25 UTC), about an hour of it waiting on the shared stack lock and the two long E2E closures"
  completed: 2026-12-13
  tasks: 3
  files: 17
---

# Phase 244 Plan 04: dev-seed loads question interchange files Summary

`yarn db:seed --template <file>` now accepts a question interchange file, either a `.json` document carrying the `openvaa-questions` marker or its `.csv` table form. It writes exactly the file's categories and questions into the project through `bulk_import`. The integration test loads the shared fixture into the live local stack and reads it back. `draft`, `custom_data`, `choices`, `category_id` and the resolved `election_ids` / `constituency_ids` all come back as the file states them (`[]` stays `[]`).

## Decisions (as the objective records them; the operator can overrule each)

- **A bare link key suppresses the fan-out.** On a category row, the presence of the bare `elections` key suppresses the full-fanout `_elections`, and `[]` counts as present. In the format, `[]` means "all elections, including later ones", and the fan-out would freeze it into today's list. The sentinel forms keep the existing rule, where an empty sentinel counts as undeclared, so no existing template changes.
- **The suppression keys are derived, not hand-written.**
  - `pipeline.ts` filters `BULK_IMPORT_LINK_KEYS.question_categories` down to the link key that `SCOPE_KEY_CONFLICTS` pairs with the `_elections` sentinel forms (`sentinelKeysFor`).
  - The comment that called a bare `elections` a phantom now states the present rule. `phantom` appears 0 times.
- **Pass 0 refuses two writers of one scope.** On `question_categories` and `questions` rows, Pass 0 refuses a scope link key given together with its sentinel form or with its id column.
  - The pairs, `SCOPE_KEY_CONFLICTS`, live in `permittedKeys.ts`.
  - They are derived from the `jsonb` rules of `LINK_SENTINELS`:
    - the rule's `refTable` is the link key;
    - its `keys` are the sentinel forms;
    - its `target.column` is the id column, plus that column's camel forms from `FIELD_MAP` (`electionIds`, `constituencyIds`).
  - At module load, each pair is checked against `BULK_IMPORT_LINK_KEYS`, and a mismatch throws.
  - `assertKnownRowProps.ts` still has one `import` statement.
- **No new CLI flag.** Loading goes through the existing `--template <path>`.
  - A `.json` file is recognised by its envelope; `.csv` was added.
  - `resolveTemplate(arg, builtIns, options?)` still works with two arguments.
- **Default prefix.** A loaded file uses `seed_` unless `--external-id-prefix` is given. The converter sets `template.externalIdPrefix` to the value it baked into the references. `seed.ts`'s later override now writes that same value, so it is idempotent.
- **`draft`.** It is written as the file states it, and an absent `draft` means published.
- **Unchanged.** `linkQuestionScopes` and the `_elections` path stay, and the default template's operation budget is not touched.

## Tasks

| Task | Name | Commits |
|------|------|---------|
| 1 | Fan-out respects a stated scope; Pass 0 refuses two writers for one scope | `72132108c` (red), `3271faccb` (green) |
| 2 | Converter, `.json` / `.csv` resolver branches, prefix passed in, compile-time parity | `abc44507d` (red), `b3f81df5e` (green) |
| 3 | Live-database integration test; targeted E2E | `d3173795c` (test + integration evidence), `05772864d` (E2E evidence) |

## Red / green

**Task 1**
- **Red.** 4 of 61 failed:
  - `pipeline.test.ts`: "a bare elections link key on a fixed[] category is declared scope, [] included".
  - `assertKnownRowProps.test.ts`: the three refusal cases, `_elections`+`elections`, `_constituencies`+`constituencies` and `elections`+`election_ids`.
- **Green.**
  - The targeted files passed 98/98.
  - The whole dev-seed suite passed 77 files / 1293 tests, inside hold `04-t1-unit` (`2026-12-13T12:35:11Z 72132108c 04-t1-unit applied=[00001 … 00029] PASS`).
  - Typecheck exited 0. Lint showed 0 errors (the 15 warnings were already there).

**Task 2**
- **Red.**
  - Both test files failed with `Cannot find module '../../src/interchange/templateFromQuestionInterchange'`.
  - Typecheck reported `TS2554: Expected 2 arguments, but got 3` on the resolver calls.
  - The parity type-test compiled clean from the start. It is an assertion over types that already agree, so it has no red state in this order. Its own control is the `Assert<…>` form, which fails to compile on any `false`.
- **Green.**
  - The resolver and converter tests passed 34/34.
  - The whole dev-seed suite passed 78 files / 1307 tests, inside hold `04-t2-unit` (`2026-12-13T12:42:01Z abc44507d 04-t2-unit … PASS`).
  - Typecheck exited 0, including the parity file. Lint had 0 errors and prettier was clean.
  - `yarn assert:comment-hygiene` reported 0 violations.

**Task 3**
- **Integration test.**
  - It ran inside hold `04-integration` (`2026-12-13T13:23:41Z b3f81df5e 04-integration applied=[00001 … 00028 00029] PASS`, hold exit 0).
  - Env was exported from `supabase status -o env` as in the CI `dev-seed-integration` job, plus `DEV_SEED_INTEGRATION_REQUIRED=1`.
  - Vitest summary line (`evidence/244-04-integration.txt`): `Test Files  1 passed (1)` / `Tests  1 passed (1)`, so it ran and did not skip.
  - The gate line shows `b3f81df5e`. The test file was in the working tree at that point and was committed unchanged right after as `d3173795c`.

## Negative controls

- **T1: link-key suppression removed.** Removing `|| hasLinkKey(qc, categoryLinkKeys)` from `attachSentinels` turned "a bare elections link key … [] included" red (1 failed / 21). The file was restored from a scratch copy.
- **T1: conflict check removed.** Replacing the `throw` of the scope-conflict loop with a no-op turned all three Pass 0 refusal cases red (3 failed / 40). The file was restored from a scratch copy.
- **T3: missing election.** This ran in a hold of its own, `04-integration-ctl` (`2026-12-13T13:24:12Z b3f81df5e 04-integration-ctl applied=[00001 … 00029] PASS`).
  - It used a scratchpad copy of the fixture where `fx-cat-other.elections` is `["fx-el-missing"]`.
  - First, the referenced elections, constituency group and constituencies were seeded under `fx-` with `yarn db:seed --template <refs.json>`.
  - Then `yarn db:seed --template <copy>.json --external-id-prefix ixq_` exited 1 with `Error: bulkImport failed: External reference not found: external_id "fx-el-missing" in table "elections"`.
  - The next hold's reset cleared what this hold wrote.

## Targeted E2E (details in `evidence/244-04-e2e.md`)

The runs were made after the last code commit, `d3173795c`. Each project had one hold that reset the database and passed the gate. No run was void, and none needed a `-r2`.

| Project | Gate | Wrapper exit | Whole run | Project | 243-full | Delta | Titles |
|---|---|---|---|---|---|---|---|
| voter-journey | `13:24:47Z d3173795c 04-e2e-voter-journey … PASS` | 0 | 5/5 (3 projects) | 3/3 | 3 | 0 | equal |
| perm-2e-asymmetric | `13:28:35Z d3173795c 04-e2e-perm-2e-asymmetric … PASS` | 0 | 397/397 (37 projects) | 1/1 | 1 | 0 | equal |
| perm-not-located-2e2cg | `13:55:15Z d3173795c 04-e2e-perm-not-located-2e2cg … PASS` | 0 | 422/422 (52 projects) | 5/5 | 5 | 0 | equal |

- All three runs had failed 0, flaky 0 and didNotRun 0.
- **Title pins against `/home/user/wt-243/tests/e2e-runs/243-full`:** every project in each run's dependency closure had a test-count delta of 0 and the same sorted title list.
- **Summed deltas for the phase-close full run:** +0 tests, no title changes.

## Deviations from Plan

### Auto-fixed / added

**1. [Rule 2 - Correctness] `--help` text updated**
- **Found during:** Task 2.
- **Issue:** `src/cli/help.ts` said that only `.ts`/`.js`/`.json` paths load from the filesystem. With this plan's change that is wrong.
- **Fix:** the help text now names `.csv` and the question interchange load. `tests/cli/help.test.ts` stays green.
- **Commit:** `b3f81df5e`. The file is not in the plan's `files_modified`.

**2. README: relative paths**
- **Issue:** `yarn db:seed` runs the CLI in `packages/dev-seed` (as a yarn workspace script), so a relative `./questions.json` resolves from there.
- **Fix:** the README examples use `"$PWD/questions.json"` and explain why.

**3. `SCOPE_KEY_CONFLICTS` id-column spellings**
- **Issue:** the plan names the id column. The guard also has to catch the column's camelCase spellings, or `electionIds` beside `elections` would slip through.
- **Fix:** it includes the camel forms that `FIELD_MAP` resolves to the column, using the same `camelFormsFor` as source (1).

**4. Integration test teardown scope**
- **Fix:** `bulkDelete` covers only the five tables the two prefixes write. Both prefixes are torn down before and after the test.

**5. Process note: `--autostash`**
- **What happened:** the push after Task 1 used `git pull --rebase --autostash` once, because `244-applied-versions.txt` was modified and not committed. The autostash applied cleanly and the stash list stayed empty.
- **Change afterwards:** every later gate append was committed with the next commit, so later pulls ran on a clean tree.

### Rebases

Every push was a clean `pull --rebase`. The pulls brought commits from 241-07 and 241-08 (frontend admin kit and `.planning`). None touched `packages/`, `apps/supabase/` or `packages/supabase-types/`, so nothing needed re-proving.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register:
- **T-244-16:** mitigated, with a test and a negative control.
- **T-244-17:** mitigated, with a test and a negative control.
- **T-244-18:** mitigated. The prefix is passed in, the later override is idempotent, and resolver tests cover the default and explicit prefixes.
- **T-244-19:** accepted. The CLI's remote rule is unchanged.

## Self-Check: PASSED

- All created files exist: the converter, its test, the parity type-test, the integration test, `evidence/244-04-integration.txt` and `evidence/244-04-e2e.md`.
- Commits `72132108c`, `3271faccb`, `abc44507d`, `b3f81df5e`, `d3173795c` and `05772864d` are on `origin/feat/admin-content-editing`.
- The plan's Task 3 `<automated>` verify printed `VERIFY-OK`.
