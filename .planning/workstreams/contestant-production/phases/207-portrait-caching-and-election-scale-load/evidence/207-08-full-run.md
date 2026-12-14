# 207-08: the phase's full-suite run

- **HEAD of the run:** `be0fb64ab0133292c1fbf15c2979d6be498e9be9` (`tests/e2e-runs/207-full/head`), after the last
  code commit of plans 207-01 to 207-07 (`650f461ac`, 207-07) and of phase 206. `worktree-status.txt` holds only the
  then-untracked `evidence/207-session-1.sh` (planning only).
- **Date (UTC):** 2026-12-06, wrapper started 03:57:07Z, ended 04:55:22Z (`results.json` `duration` 3,455,533 ms).
- **Baseline:** `209-full-2`, 973/973 across 137 projects at `ceb047ce1`.
- **Expected: 1017**, not the plan text's 974. The plan predates phase 206's merge onto this tree; the summed deltas
  since `209-full-2` are phase 206's `contestant-entry-phone` +39 and `contestant-identity-provider` +4, and 207-02's
  `voter-portrait-cache` +1 (a new project); every other project +0. 973 + 43 + 1 = 1017.

## The run

```bash
flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/207-full --no-db-reset --no-watch'
```

- **Run dir:** `tests/e2e-runs/207-full`
- **Wrapper exit:** 0 (`exit`, `wrapper-exit`). No `VOID-host-suspend.txt`. Preflight 1 success, 0 failures.
  Restore: `restore: ok`.
- **Totals (`results.json` stats):** expected **1017**, unexpected 0, flaky 0, skipped 0; no test has a second result.
  `node tests/scripts/e2e-evidence.mjs tests/e2e-runs/207-full`: total 1017, passed 1017, failed 0, flaky 0, skipped 0,
  didNotRun 0.
- `admin-account-flows.spec.ts:161` (open in phase 209's `deferred-items.md`) passed; it did not recur.

## Reconciliation against `209-full-2` (from both `results.json`)

| Project | `209-full-2` | Delta | Expected | Actual |
|---|---|---|---|---|
| `contestant-entry-phone` | 28 | +39 | 67 | 67 |
| `contestant-identity-provider` | 44 | +4 | 48 | 48 |
| `voter-portrait-cache` (new) | 0 | +1 | 1 | 1 |
| `voter-results-redraw` | 5 | +0 | 5 | 5 |
| `voter-journey` | 2 | +0 | 2 | 2 |
| `voter-dark-mode` | 1 | +0 | 1 | 1 |
| `voter-nominations` | 1 | +0 | 1 | 1 |
| `cold-entry-dataroot` | 3 | +0 | 3 | 3 |
| `storage-cleanup` | 3 | +0 | 3 | 3 |
| `admin-contestants` | 46 | +0 | 46 | 46 |
| `perm-organization-editing` | 47 | +0 | 47 | 47 |
| `perm-candidate-editing` | 36 | +0 | 36 | 36 |
| `contestant-journey` | 3 | +0 | 3 | 3 |
| `perm-closed-project` | 22 | +0 | 22 | 22 |
| the other 125 projects | 732 | +0 | 732 | 732, each equal to its baseline |
| **all 138 projects** | **973** | **+44** | **1017** | **1017** |

The eleven projects named in `207-01-PLAN.md` § Execution conventions are listed by name.

Titles compared by project, file and full title: **0 removed, 44 added**, all in the three projects above
(`contestant-entry-phone` 39, `contestant-identity-provider` 4: the four Finnish and Swedish 320 px views,
`voter-portrait-cache` 1: "results portraits are renditions served from the browser cache on a second load").

The opt-in visual project is not part of the default run and was not run; no baseline was re-captured.

## Gates on the same tree

Run before the full run, on `be0fb64ab` with `git status --porcelain -- apps packages tests infra` empty:

| Gate | Result |
|---|---|
| `yarn build` | exit 0, 14/14 tasks |
| `yarn test:unit` | exit 0, 27/27 tasks (frontend 11723 passed / 33 skipped; dev-seed 77 files; infra 28 files, 963 passed) |
| `TURBO_ENV_MODE=loose yarn lint:check` | exit 0 |
| `yarn format:check` | exit 0 |
| `yarn assert:comment-hygiene` | exit 0, 0 violations |
| `yarn assert:e2e-coverage-tags` | exit 0, 1017 tests in the default run, 6 of 6 tags |
| `yarn assert:a11y-scan-wiring` | exit 0, 0 violations |
| `infra/scripts/load-check.sh --self-test` | exit 0, 34 cases, 0 failed |
| `infra/scripts/load-check/candidate-load-check.sh --self-test` | exit 0, 34 cases, 0 failed |
| `bash evidence/207-session-1-selftest.sh` | exit 0, 14 scenarios, 114 checks |

## The tree to deploy

The commits after `be0fb64ab` change `.planning/` only: `git diff --stat be0fb64ab HEAD -- apps packages tests infra`
is empty. **The operator deploys this HEAD at session 1 step 1**: the HEAD of `feat/v2.18-contestant-production` after
plan 207-08's last commit, whose `apps/`, `packages/`, `tests/` and `infra/` equal those of `be0fb64ab`. Step 0 of the
session script refuses any other commit than the checked-out HEAD.

**Superseded 2026-12-08:** session 1 deploys the HEAD of phase 206's full run, named in `206-13-full-run.md`; this tree predates F-01 and the commits since `be0fb64ab`.
