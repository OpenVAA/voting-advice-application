---
phase: 269-staticsettings-pruned
plan: 01
subsystem: frontend supabase adapter, hosted-settings guard, hosted probe
tags: [static-settings, page-size, max_rows, parity-guard, probe]
requires: []
provides:
  - SUPABASE_PAGE_SIZE, the one frontend page size, in apps/frontend/src/lib/api/adapters/supabase/pageSize.ts
  - pageSize.parity.test.ts holding it equal to config.toml [api] max_rows and hosted-settings.json api.max_rows
  - scripts/lib/page-size.mjs, the line reader the guard and the probe share
  - the guard's `pageSize` channel and `--page-size` flag; the probe's EXPECTED_PATHS.pageSize
affects: [269-02, 269-04]
tech-stack:
  added: []
  patterns:
    - "a frontend parity test reading repo files under `@vitest-environment node`, with a local line read instead of importing an untyped script module into svelte-check"
key-files:
  created:
    - apps/frontend/src/lib/api/adapters/supabase/pageSize.ts
    - apps/frontend/src/lib/api/adapters/supabase/pageSize.parity.test.ts
    - scripts/lib/page-size.mjs (renamed from scripts/lib/static-settings.mjs)
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - apps/supabase/supabase/config.toml
    - packages/app-shared/src/utils/fetchAllRows.ts
    - scripts/assert-project-scoped-queries.mjs
    - scripts/lib/tfvars.mjs
    - scripts/assert-hosted-settings-parity.mjs
    - scripts/fixtures/hosted-settings-parity/cases.mjs
    - scripts/tests/hostedSettingsParityGate.test.ts
    - infra/scripts/probe/expected.mjs
    - infra/scripts/probe/checks.mjs
    - infra/scripts/probe-hosted.mjs
    - infra/scripts/probe-hosted.test.ts
decisions:
  - "Operator round read before any edit: no box ticked, so every item is at its star (Q1 application tier, Q2 remove logo, Q3 named build error, Q4 SUPABASE_PAGE_SIZE in pageSize.ts, Q5 both checks, Q6 hold STATIC-04/05, Q7 full run in 269-05). No stop box ticked."
  - "The parity test reads `[api] max_rows` with its own small line read instead of importing scripts/lib/config-toml.mjs: that untyped module pulled into the frontend's svelte-check produced 26 implicit-any errors and a not-in-project error, and adding it to apps/frontend/tsconfig.json was outside the plan's files."
  - "The readers import `../pageSize` without the `.ts` extension, matching every other relative import in those two files (the plan text said `../pageSize.ts`)."
metrics:
  duration: ~45 min
  completed: 2026-12-17
---

# Phase 269 Plan 01: The page size is one frontend constant Summary

The page size the Supabase data provider and admin writer request is now `SUPABASE_PAGE_SIZE = 50000` in `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts`, and nothing outside `packages/app-shared/src/settings` reads `staticSettings.dataAdapter` any more. Three checks hold the constant equal to `max_rows`: a new frontend unit test, the hosted-settings parity guard and the hosted probe. The guard and probe read the constant's line through `scripts/lib/page-size.mjs`. Each check was seen failing on a planted mismatch first. `staticSettings.dataAdapter` is still defined and read by nothing; 269-02 Task 2 removes it.

## Operator round

`269-OPERATOR-ROUND.md` has no ticked box, so every item stays at its star. No stop box was ticked, so there was no hand-back.

## Tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | The constant, its parity test, the readers switched | `d1167ced3` | pageSize.ts, pageSize.parity.test.ts, supabaseDataProvider.ts (+ test comment), supabaseAdminWriter.ts, config.toml, fetchAllRows.ts TSDoc, assert-project-scoped-queries.mjs |
| 2 | The hosted-settings guard and probe repointed to the constant | `009850ade` | scripts/lib/page-size.mjs (rename), tfvars.mjs header, assert-hosted-settings-parity.mjs, cases.mjs, hostedSettingsParityGate.test.ts, probe expected.mjs, checks.mjs, probe-hosted.mjs, probe-hosted.test.ts |
| 3 | Targeted E2E runs | none | none |

## Red first and negative controls

- **Parity test, red:** `pageSize.parity.test.ts` written before the module existed failed with `Failed to resolve import "./pageSize.ts"`.
- **Parity test, planted control:** with the constant set to `49999`, `the Supabase page size > equals max_rows of the local stack and of a hosted project` failed with `SUPABASE_PAGE_SIZE is 49999, apps/supabase/supabase/config.toml [api] max_rows is 50000 and infra/modules/supabase/hosted-settings.json api.max_rows is 50000; the three must be equal`. The edit was reverted by hand, because `pageSize.ts` was still untracked and `git checkout --` could not restore it. It was made again on the final test text, with the same red result. Both commits hold `= 50000;`, and `grep -c` prints 1.
- **In-test controls:** `pageSizeParity` answers one message for each of `(50000, 50000, 1000)`, `(50000, 1000, 50000)` and `(1000, 50000, 50000)`. `readLocalMaxRows` ignores `max_rows` outside `[api]` and refuses a missing or doubled key, naming `config.toml`.
- **Gate and probe tests, red:** after the new fixtures and cases were written and before the guard and probe changed, `hostedSettingsParityGate.test.ts` failed 118 of 135. Every fixture case failed, because the `pageSize` channel was unknown to the guard. So did `fails on a page-size module that disagrees with max_rows and names the constant and the file` and `refuses an unknown argument with a usage error` (which now asserts `--page-size <file>`). In `yarn test:unit:infra`, 10 of 1073 failed, among them `reads the page size from the frontend constant, ignoring a commented-out line`, `names pageSize.ts when SUPABASE_PAGE_SIZE is missing, written twice or unreadable` and `fails when the JSON and pageSize disagree, naming both`. The other `withRepo` cases failed too, because the temporary repository no longer held `staticSettings.ts`. After the change: 135/135 and 1073/1073.
- **Guard, planted copy:** `node scripts/assert-hosted-settings-parity.mjs --page-size <scratch>/pageSize.ts` with the copy at `1000` exited 1 with `<scratch>/pageSize.ts: api/max_rows: config.toml 50000, hosted api.max_rows 50000, SUPABASE_PAGE_SIZE 1000; all three must be equal — …` and `max_rows compared three ways: config.toml 50000.`. `yarn assert:hosted-settings-parity` passes on the tree.

## Gates (on `009850ade`)

`yarn build`, `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`, `yarn typecheck`, `yarn workspace @openvaa/frontend typecheck` (0 errors, 0 warnings), `yarn lint:check` (which runs `assert:hosted-settings-parity`, `assert:project-scoped-queries` and `assert:comment-hygiene`) and `yarn format:check` were all green. `yarn test:unit` was also green before the Task 1 commit, after the deviation below was fixed.

Acceptance greps:
- `git grep -n dataAdapter -- apps/frontend/src packages/app-shared/src/utils/fetchAllRows.ts` prints nothing.
- `git grep -n dataAdapter` over the hosted-settings guard paths and `infra/scripts` prints nothing.
- Under `packages/app-shared/src`, `dataAdapter` appears only in `staticSettings.ts`, `staticSettings.schema.ts`, `staticSettings.schema.test.ts`, `resolveStaticSettings.ts` and `resolveStaticSettings.test.ts`.
- `git grep "static-settings.mjs\|--static-settings" -- . ':!.planning'` prints nothing.
- `SUPABASE_PAGE_SIZE` appears 6 times in `supabaseDataProvider.ts` and 7 in `supabaseAdminWriter.ts` (counting the import).
- In `config.toml`, `planning` appears 0 times and `^max_rows = 50000$` once.

## Targeted E2E

Every run used `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<dir> --no-db-reset --no-watch --project <p>`, with dependencies, one after another, after `009850ade`. Before the first run, no other `e2e-run.sh`, Playwright or `supabase db reset|test db` process was running.

| Run dir | Exit | Void | expected / unexpected / skipped / flaky | Project count (baseline `268-full`) | Delta | Titles = `268-full` |
|---|---|---|---|---|---|---|
| `tests/e2e-runs/269-01-voter-journey` | 0 | no | 5 / 0 / 0 / 0 | voter-journey 3 (3) | 0 | yes (and the setup/teardown deps) |
| `tests/e2e-runs/269-01-cold-entry-dataroot` | 0 | no | 7 / 0 / 0 / 0 | cold-entry-dataroot 5 (5) | 0 | yes |
| `tests/e2e-runs/269-01-cold-entry-dataroot-contestant` | 0 | no | 5 / 0 / 0 / 0 | cold-entry-dataroot-contestant 1 (1) | 0 | yes |
| `tests/e2e-runs/269-01-admin-questions` | 0 | no | 68 / 0 / 0 / 0 | admin-questions 66 (66) | 0 | yes |

The dependency projects' counts and titles also equal `268-full`: data-setup-base 1, data-teardown-base 1, auth-setup 2. This plan adds no E2E spec, so its delta is 0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The project-scoped query guard must list the new adapter source**
- **Found during:** Task 1, `yarn test:unit`.
- **Issue:** Two tests failed in `packages/dev-seed/tests/projectScopingGate.test.ts`: `names every adapter source in GUARDED_SOURCES` and `proves itself against its fixtures in the spelling that is actually wired, with no flag`. Every file under the adapter directory must be named in `GUARDED_SOURCES` of `scripts/assert-project-scoped-queries.mjs`, and `pageSize.ts` was not.
- **Fix:** Added `${ADAPTER_DIR}/pageSize.ts` to `GUARDED_SOURCES`. The guard now reports 28 guarded sources and 28 on disk, with 0 violations. The gate test passes 121/121.
- **Files modified:** `scripts/assert-project-scoped-queries.mjs`, which is outside the plan's `files_modified`.
- **Commit:** `d1167ced3`

**2. [Rule 1 - Bug] The guard's `max_rows` row gave a false reason**
- **Found during:** Task 2, planted-copy run.
- **Issue:** The finding's reason said "the frontend reads each collection in one request and does not paginate". That is false: every read is paged through `fetchAllRows` at `SUPABASE_PAGE_SIZE`.
- **Fix:** The reason now reads "a cap below the page size of the frontend's paged reads can end a read at its first short page, which truncates a response without an error".
- **Files modified:** `scripts/assert-hosted-settings-parity.mjs` (in the plan's files).
- **Commit:** `009850ade`

**3. [Rule 3 - Blocking] The parity test does not import `scripts/lib/config-toml.mjs`**
- **Found during:** Task 1, frontend typecheck.
- **Issue:** Importing the untyped `.mjs` made `svelte-check` type-check it inside the frontend project. That gave 26 implicit-any errors, one "not listed within the file list" error and an `inTables` signature mismatch.
- **Fix:** The test reads the `[api]` table with a local line read (header regex and one `max_rows` assignment, refusing zero, two or a non-integer form), so `tsconfig.json` is unchanged. The file also carries `@vitest-environment node`, because `import.meta.url` is not a file URL in the frontend's default test environment.
- **Commit:** `d1167ced3`

### Instruction differences

- The plan's execution constraints say not to push and not to edit STATE/ROADMAP. The orchestrator's prompt says to push after each commit batch and to update STATE/ROADMAP, and that was followed: both commits were pushed fast-forward to `origin/feat/multi-tenant-foundations`.

## Known Stubs

None.

## Threat Flags

None. T-269-01 is mitigated by three checks, each seen red. T-269-02 is unchanged in this plan: the resolver still refuses `dataAdapter` in an overlay, and 269-02 keeps that refusal named.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/api/adapters/supabase/pageSize.ts
- FOUND: apps/frontend/src/lib/api/adapters/supabase/pageSize.parity.test.ts
- FOUND: scripts/lib/page-size.mjs; absent: scripts/lib/static-settings.mjs
- FOUND: d1167ced3, 009850ade
