# 211-04: the phase's full-suite run

- **HEAD of the run:** `c858ae1cda72f391681fd89a96902e65c41e56a0` (`tests/e2e-runs/211-full/head`): every code commit
  of plans 211-01 to 211-04 (`2eab52108`, `ba87aba6d`; `ba2e09ed0`, `e1aab3066`, `19e49927d`; `b894ba2e7`,
  `43786c11a`, `3f576e596`; `9b200cd8a`, `978e287e4`, `a5ffa4f35`, `c858ae1cd`), on top of the spike commits since
  `206-full` (`e194d50e7`, `03260d322`, `b57292b76`, `4061db036`, `7456f4d03`, `a1abc897a`). `worktree-status.txt`
  is empty: `git status --porcelain -- apps packages tests infra` printed nothing at the start.
- **Date (UTC):** 2026-12-10, wrapper started 07:30:33Z, ended 08:18:36Z (Playwright 47.5 min, `e2e-evidence.mjs`
  wall clock 47.5 min). `E2E_SLOW_HOST=1` (3 workers, 180 s ceiling).
- **Last full run on record before it:** `206-full`, 1018/1018 at `d8666e2dd` (`206-13-full-run.md`).
- **Expected: 1018** = `206-full` 1018 + 211-01 +0 + 211-02 +0 + 211-03 +0 + 211-04 +0. Computed before the run:
  `npx playwright test -c tests/playwright.config.ts --list --grep-invert @probe | tail -1` printed
  `Total: 1018 tests in 157 files`, and `git diff --stat d8666e2dd..HEAD -- tests/` printed nothing.

## The run

```bash
tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/211-full --no-db-reset --no-watch
node tests/scripts/e2e-evidence.mjs tests/e2e-runs/211-full
```

`e2e-evidence.mjs: tests/e2e-runs/211-full -- total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0`

- **Wrapper exit:** 0 (`exit`, `wrapper-exit`). No `VOID-host-suspend.txt` (`summary.void` null). Preflight 1
  success, 0 failures. Restore: `restore: ok` (08:18:19Z to 08:18:36Z).
- **Totals (`e2e-evidence.mjs`):** total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0, over 138
  projects, each with `passed == total`. One run; no re-run was needed.
- **`perm-org-matching`** (exact organization scores, deferred to this run by 211-03): 3/3 passed.

## Reconciliation against `206-full`

| Source | Delta | Running total |
|---|---|---|
| `206-full` (`d8666e2dd`) | | 1018 |
| 211-01 (core encoding, no route or spec) | +0 | 1018 |
| 211-02 (data class, bounds, unsupported-type message) | +0 | 1018 |
| 211-03 (matching example, all-missing reference filter) | +0 | 1018 |
| 211-04 (Borda imputation, spike-route gate fixes) | +0 | 1018 |
| **Expected** | **+0** | **1018** |
| **Actual** | | **1018 passed of 1018** |

## Titles against `206-full`

Unchanged: `tests/` has no diff since `d8666e2dd` (`git diff --stat d8666e2dd..HEAD -- tests/` empty), and the listed
total equals `206-full`'s.

## The changes the ROADMAP names as uncovered

Both are now covered by this run: the tracked spike route `apps/frontend/src/routes/spike/preference-order/`
(`b57292b76` to `a1abc897a`, plus its lint/format fix `a5ffa4f35` and its pageview listing `c858ae1cd`) and the move
icons in `SelectMultiplePart` and `MultipleTextPart` (`7456f4d03`).

## Gates on the same tree

Run on `c858ae1cd` with `git status --porcelain -- apps packages tests infra` empty, before the full run, with the
stack up:

| Gate | Result |
|---|---|
| `yarn build` | exit 0, 14/14 tasks |
| `yarn test:unit` | exit 0, 27/27 tasks (frontend 12046 passed / 33 skipped; infra 963 passed) |
| `TURBO_ENV_MODE=loose yarn lint:check` | exit 0 |
| `yarn format:check` | exit 0 |
| `yarn assert:comment-hygiene` | exit 0, 2868 files, 0 violations |
| `yarn assert:e2e-coverage-tags` | exit 0, 1018 tests in the default run, 6 of 6 tags |
| `yarn assert:a11y-scan-wiring` | exit 0, 0 violations |

## Targeted runs of the phase

| Plan | Run dir | Result |
|---|---|---|
| 211-01 | none (no route, spec or fixture drives the new functions) | — |
| 211-02 | `tests/e2e-runs/211-02-contestant-journey` | 7/7 |
| 211-02 | `tests/e2e-runs/211-02-contestant-a11y-scan` | 51/51 |
| 211-02 | `tests/e2e-runs/211-02-perm-candidate-editing` | 820/820 |
| 211-03 | `tests/e2e-runs/211-03-voter-journey` | 4/4 |

## Defects found

The first pass of the gates at `978e287e4` was red on three gates, all caused by the spike route committed after
`206-full`:

- **`yarn workspace @openvaa/frontend lint` (inside `lint:check`):** 21 `func-style` errors and one
  `consistent-type-imports` error in `apps/frontend/src/routes/spike/preference-order/`. Fixed in `a5ffa4f35`
  (`fix(211-04): bring the preference-order spike route under the frontend lint and format gates`): arrow consts
  become function declarations, `RankingPool` imports the `Attachment` type.
- **`yarn format:check`:** nine files of the same route unformatted. Fixed by `prettier --write` in the same commit.
- **`yarn test:unit`:** `src/lib/analytics/pageviewRoutes.test.ts`, 3 failed: the route-tree walk found
  `/spike/preference-order` neither in `PAGEVIEW_ROUTES` nor in `PAGES_WITHOUT_PAGEVIEW`. Fixed in `c858ae1cd`
  (`fix(211-04): list the preference-order spike route as a page without a pageview`); the route belongs to no app.
  When a later phase removes the spike route, the test `every page without a pageview is a page route …` fails until
  that entry is removed too.

Every gate then re-ran green on `c858ae1cd`. The full run found none.
