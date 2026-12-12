# 207-12: the phase's full-suite run

- **HEAD of the run:** `c07971dfe543a922981ad97c1918d371ada0cf51` (`tests/e2e-runs/207-final-full-3/head`): phase
  207's last commit (207-14's SUMMARY commit), after 207-10, 207-11 and 207-14. `git status --porcelain -- apps/frontend
  apps/supabase packages tests infra` printed nothing at the start of the gates and of every run.
- **Date (UTC):** 2026-12-09, wrapper started 13:14:51Z, ended 13:46:52Z (32 min, 6 workers, `caffeinate -dimsu` held
  by the wrapper). Run on the operator's macOS workstation, not a cloud session.
- **Last full run on record before it:** `206-full`, 1018/1018 at `d8666e2dd` (`206-13-full-run.md`). Its run
  directory is not on this host, so the reconciliation below takes `206-full`'s per-project counts from that record.

```
GATES_HEAD=c07971dfe543a922981ad97c1918d371ada0cf51
GATES_TREE_CLEAN=yes (git status --porcelain -- apps/frontend apps/supabase packages tests infra: empty)
DOCS_RESIDUE_LINES=43
```

`DOCS_RESIDUE_LINES` counts `git status --porcelain -- apps/docs`: `apps/docs/src/lib/navigation.config.ts`, the
generated component pages and the untracked `actAsBanner/` directory, none of them this phase's and none staged. The
other untracked entries at the start were `docs/.svelte-kit/`, `frontend/` (a root-level directory of an older repo
layout) and the workstream's `state.json`; `tests/node_modules/` (gitignored) is described under the lint gate.

## Gates on the same tree

Each gate ran in the background with its log and exit status in files, on `GATES_HEAD`, before the full run.

```
GATE_BUILD_EXIT=0
GATE_TEST_UNIT_EXIT=0
GATE_LINT_CHECK_EXIT=1
GATE_RED_FROM_RESIDUE=lint:check file=apps/docs/src/lib/navigation.config.ts
GATE_RED_FROM_RESIDUE=lint:check file=tests/node_modules/@types/node/package.json
GATE_LINT_CHECK_WITHOUT_RESIDUE_EXIT=0
GATE_FORMAT_CHECK_EXIT=1
GATE_RED_FROM_RESIDUE=format:check file=frontend/.svelte-kit
GATE_RED_FROM_RESIDUE=format:check file=apps/docs/src/routes/(content)/developers-guide/frontend/components/generated
GATE_FORMAT_CHECK_WITHOUT_RESIDUE_EXIT=0
GATE_TERRAFORM_FMT_EXIT=0
GATE_TERRAFORM_INIT_EXIT=0
GATE_TERRAFORM_TEST_EXIT=0
GATE_LOAD_CHECK_SELF_TEST_EXIT=0
GATE_SESSION_SELF_TEST_EXIT=0
```

| Gate | Result |
|---|---|
| `yarn build` | exit 0, 14/14 tasks (13 cached) |
| `yarn test:unit` | exit 0, 27/27 tasks (frontend 12016 passed / 33 skipped). The local stack was down at that moment, so the dev-seed integration tier printed `integration tier SKIPPED`. Re-run once the wrapper had started the stack, with the local stack's URL and keys in the environment and `TURBO_ENV_MODE=loose`: `@openvaa/dev-seed` 1282 passed (1282), the integration tier ran. That re-run's one red, the frontend's `supabaseDataWriter.integration.test.ts`, is a file the default unit run skips (it is gated on `SUPABASE_URL` and belongs to CI's `dev-seed-integration` job); with the CI job's `SUPABASE_PUBLISHABLE_KEY` added, it still needs that job's Edge Function environment (`account-access` answers non-2xx). It is not part of this gate |
| `yarn lint:check` | exit 1, red only from residue (see below); every part of the chain green without it |
| `yarn format:check` | exit 1, red only from residue (see below); green without it |
| `terraform fmt -check -recursive -diff infra` | exit 0 |
| `terraform -chdir=infra/modules/supabase init -backend=false -lockfile=readonly` | exit 0 |
| `terraform -chdir=infra/modules/supabase test -no-color` | exit 0, `Success! 17 passed, 0 failed.` |
| `bash infra/scripts/load-check/candidate-load-check.sh --self-test` | exit 0, `self_test summary cases=35 failed=0` |
| `bash …/evidence/207-session-1-selftest.sh` | exit 0, `ALL 37 SCENARIOS PASSED (369 checks)` |

**`lint:check`.** The chain stops at its first red, so each part was run on its own:

- `turbo run lint --continue`: 11 of 12 tasks successful; the one failure is `@openvaa/docs#lint`, 208 `quotes`
  errors, all in `apps/docs/src/lib/navigation.config.ts` (residue).
- The rest of the chain (`eslint tests`, `typecheck:tests`, `typecheck` and the 24 `assert:*` scripts, including
  `assert:comment-hygiene` with 0 violations) failed at `typecheck:tests` with 11 `Buffer`/`Uint8Array` errors, the
  same 11 that 207-09 recorded as known. Their cause is `tests/node_modules/`, a gitignored leftover holding
  `@types/node` 20.14.15 (dated 2024-11-02; `tests/` is not a workspace and has no `package.json`), which shadows the
  workspace's `@types/node` 24.19.2 for files under `tests/`. With that directory moved aside for the duration, the
  whole rest of the chain exited 0; the directory was then put back unchanged. A clean checkout, as CI's, has no
  such directory.

**`format:check`.** `prettier --check .` warned on 1639 files, every one under the untracked root
`frontend/.svelte-kit/`. `prettier --check .` with `.gitignore`, `.prettierignore` and an ignore of the untracked
`frontend/` and `docs/.svelte-kit/` exited 0 (`All matched files use Prettier code style!`). The chain's last part,
`yarn workspace @openvaa/docs format:check`, warned on 38 files, every one of them a modified or untracked
`apps/docs` residue file (compared line by line with `git status --porcelain -- apps/docs`).

Plan 207-13's CI run, which builds from a clean commit, answers both residue-only reds.

## The expected total

- `npx playwright test -c tests/playwright.config.ts --list` at `GATES_HEAD`: 1021 tests in 139 projects, of which 3
  are `_probes`, which the default run excludes.
- `git diff --stat d8666e2dd HEAD -- tests`: empty. No file under `tests/` changed since `206-full`'s HEAD.
- Plans 207-09, 207-10, 207-11 and 207-14 report +0 (no Playwright project drives `infra/`, `.planning/`, the docs
  site or `packages/dev-seed`'s chunking).
- Expected: 1018 = `206-full` 1018 + 0, equal to the listed total, so no difference needed attributing.

```
LISTED_TOTAL=1018
LISTED_PROBES=3
EXPECTED_TOTAL=1018
```

## The runs

This checkout has no root `.env`. The wrapper reads `SUPABASE_SECRET_KEY` from the environment or `.env`, and the
dev server takes its settings from them. The documented environment is a root `.env` copied from `.env.example`
with the local stack's two keys filled in (`.claude/cloud-environment/setup.sh` builds it that way). It was given
without writing a `.env`: a runner in the session scratchpad put the 31 assignments of `.env.example` into the
environment, set `SUPABASE_SECRET_KEY` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY` from `supabase status -o env` of the
local stack, printed no value, and ran the wrapper. `flock` and `openvaa-stack-up` exist only in cloud sessions; on
this host the wrapper starts the stack itself (`yarn db:start` under `--no-db-reset`), and no other E2E run or
Playwright process was running at any start.

1. `tests/e2e-runs/207-final-full` (13:01:53Z to 13:02:08Z): wrapper exit 4 before the database preparation,
   `SUPABASE_SECRET_KEY not in the environment or …/.env`. No spec ran. Kept.
2. `tests/e2e-runs/207-final-full-2` (13:03:09Z to 13:14:17Z), with only the URL and the two keys exported: red,
   wrapper exit 1, no void marker, restore ok. Totals 1018: passed 489, failed 1, didNotRun 528. The failure is
   `voter-pageview-only` (`voter-pageview-only.spec.ts:72`, "with trackEvents off › only pageviews without an id are
   sent, and no consent prompt appears"): `Error: no pageview reached the relay path /api/usage: the server must run
   with ANALYTICS_PROVIDER=log, as .env.example sets it`. The 528 did-not-run are its cascade: the project is a
   dependency of `data-setup-perm-1e1cg1co`, which every perm project's chain follows. Root cause: the run's
   environment lacked `.env.example`'s `ANALYTICS_PROVIDER=log`, not the tree. Fix: the runner gives the whole
   `.env.example` environment. Kept, and the whole suite run again.
3. `tests/e2e-runs/207-final-full-3`: green.

```bash
node <scratchpad>/run-e2e.mjs tests/e2e-runs/207-final-full-3
#   = the .env.example environment + the local stack's two keys, then:
#     tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/207-final-full-3 --no-db-reset --no-watch
node tests/scripts/e2e-evidence.mjs tests/e2e-runs/207-final-full-3
```

run-dir green: tests/e2e-runs/207-final-full-3

- **Wrapper exit:** 0 (`exit`, `wrapper-exit`). No `VOID-host-suspend.txt` (`summary.void` unset). Preflight 1
  success, 0 failures. Restore: `restore: ok` (ended 13:46:52Z). Dev server on port 5173, project
  `00000000-0000-0000-0000-0000000000e2`.
- **Totals (`e2e-evidence.mjs`):** total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0.
- `worktree-status.txt` holds 46 lines: the 43 `apps/docs` residue lines and the three untracked entries named above;
  nothing under `apps/frontend`, `apps/supabase`, `packages`, `tests` or `infra`.

## Reconciliation (from `summary.json` `byProject` against the `--list` counts)

| Project | `209-full-2` | `206-full` | Delta since `206-full` | Listed at HEAD | Actual |
|---|---|---|---|---|---|
| `contestant-entry-phone` | 28 | 67 | +0 | 67 | 67 |
| `contestant-identity-provider` | 44 | 48 | +0 | 48 | 48 |
| `voter-portrait-cache` | 0 | 1 | +0 | 1 | 1 |
| `perm-candidate-editing` | 36 | 37 | +0 | 37 | 37 |
| `perm-contestant-nominations` | 164 | 164 | +0 | 164 | 164 |
| `perm-organization-editing` | 47 | 47 | +0 | 47 | 47 |
| the other 132 projects | 654 | 654 | +0 | 654 | 654 |
| **all 138 projects** | **973** | **1018** | **+0** | **1018** | **1018** |

Every one of the 138 projects has `byProject[p].total` equal to its `--list` count and `passed` equal to `total`.

```
PROJECTS_EQUAL_TO_LIST=yes
```

Titles: every listed test of the default run ran and passed (1018 of 1018). No file under `tests/` changed since
`206-full`, so its title set is unchanged.

## The tree to deploy

Session 2 deploys this run's HEAD, or a later HEAD whose tree outside `.planning/` equals it: `git diff --quiet
E2E_FULL_HEAD HEAD -- . ':!.planning'` must exit 0. Against `206-full`'s `d8666e2dd`, the tree outside `.planning/`
differs in 30 files of `apps/docs`, `packages/dev-seed` and `infra` (`git diff --stat d8666e2dd HEAD -- apps packages
infra`), none served by the frontend and none driven by a Playwright project.

E2E_FULL_HEAD=c07971dfe543a922981ad97c1918d371ada0cf51
