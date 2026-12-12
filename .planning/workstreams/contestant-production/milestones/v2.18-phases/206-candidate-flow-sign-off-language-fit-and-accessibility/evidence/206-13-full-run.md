# 206-13: the phase's full-suite run

- **HEAD of the run:** `d8666e2dd731a2fa742dc4d7246e32eec841fb97` (`tests/e2e-runs/206-full/head`): phase 206's last
  code commit (206-12, `3f80765d5`), the operator commits since `207-full`, and this plan's `d8666e2dd` (the
  `format:check` fix, generated docs pages only). `worktree-status.txt` is empty: `git status --porcelain -- apps
  packages tests` printed nothing at the start, and no red window was open.
- **Date (UTC):** 2026-12-08, wrapper started 17:37:48Z, ended 18:38:34Z (Playwright 1.0 h; `e2e-evidence.mjs`
  wall clock 60.1 min). `E2E_SLOW_HOST=1` (3 workers, 180 s ceiling).
- **Last full run on record before it:** `207-full`, 1017/1017 at `be0fb64ab` (`207-08-full-run.md`).
- **Expected: 1018** = `207-full` 1017 + `perm-candidate-editing` +1 (`656ffd9fa`); 206-12 +0. The same total from the
  older baseline: `209-full-2` 973 + phase 206's +43 (`contestant-entry-phone` +39, `contestant-identity-provider`
  +4) + 207-02's +1 (`voter-portrait-cache`) + `perm-candidate-editing` +1 = 1018. Computed before the run from
  `npx playwright test -c tests/playwright.config.ts --list` at HEAD (1021 listed, of which 3 are `_probes`, which the
  default run excludes).

## The run

```bash
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && bash tests/e2e-runs/206-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/206-full --no-db-reset --no-watch'
node tests/scripts/e2e-evidence.mjs tests/e2e-runs/206-full
```

run-dir green: tests/e2e-runs/206-full

- **Wrapper exit:** 0 (`exit`, `wrapper-exit`). No `VOID-host-suspend.txt` (`summary.void` unset). Preflight 1
  success, 0 failures. Restore: `restore: ok` (18:38:14Z to 18:38:34Z).
- **Totals (`e2e-evidence.mjs`):** total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0. One run; no
  re-run was needed.

## Reconciliation (from the three `summary.json` `byProject`)

| Project | `209-full-2` | `207-full` | Delta since `207-full` | Source | Expected | Actual |
|---|---|---|---|---|---|---|
| `contestant-entry-phone` | 28 | 67 | +0 | (+39 since `209-full-2`: 206-03) | 67 | 67 |
| `contestant-identity-provider` | 44 | 48 | +0 | (+4 since `209-full-2`: 206-04) | 48 | 48 |
| `voter-portrait-cache` (new in 207-02) | 0 | 1 | +0 | (+1 since `209-full-2`: 207-02) | 1 | 1 |
| `perm-candidate-editing` | 36 | 36 | **+1** | `656ffd9fa` (`answer-all.spec.ts` replaced by `questions-overview.spec.ts`) | 37 | 37 |
| `perm-contestant-nominations` | 164 | 164 | +0 (one title renamed) | `e5a3cfca2` | 164 | 164 |
| `perm-organization-editing` | 47 | 47 | +0 (two titles renamed) | 206-12 `3f80765d5` | 47 | 47 |
| the other 132 projects | 654 | 654 | +0 | — | 654 | 654, each equal to `207-full` and `209-full-2` |
| **all 138 projects** | **973** (137) | **1017** | **+1** | | **1018** | **1018** |

Every project passed every test (`byProject[p].passed == total` for all 138).

## Titles against `207-full`

Compared by project, file and full title path from both `results.json`: **11 removed, 12 added**, all attributed.

- `perm-candidate-editing`, `656ffd9fa` (+1): removed the 8 of `answer-all.spec.ts` ("perm-candidate-editing: every
  opinion question on one page › …": four `all:` tests and the light and dark scans of `cand-editing-questions-all`
  and `cand-editing-questions-all-answered`); added the 9 of `questions-overview.spec.ts` ("perm-candidate-editing:
  the questions list answered in place › …": five `overview:` tests and the light and dark scans of
  `cand-editing-questions-overview` and `cand-editing-questions-overview-answered`).
- `perm-contestant-nominations`, `e5a3cfca2` (renamed): "nominations-view: Add a nomination is offered below the cards
  while another can be added" → "nominations-view: Edit nominations is offered below the cards while another can be
  added".
- `perm-organization-editing`, 206-12 `3f80765d5` (renamed, 320 and 390 px): "phone: the page for an entity with no
  opinion question fits the viewport, and its button is of full size" → "… and its Return link is of full size".

The title set equals that of 206-12's covering run `206-12-perm-closed-project` (1018 = 1018, no difference).

## Gates on the same tree

Run on `d8666e2dd` with `git status --porcelain -- apps packages tests infra` empty, before the full run:

| Gate | Result |
|---|---|
| `yarn build` | exit 0, 14/14 tasks |
| `yarn test:unit` | exit 0, 27/27 tasks (frontend 12016 passed / 33 skipped; infra 963 passed) |
| `TURBO_ENV_MODE=loose yarn lint:check` | exit 0 |
| `yarn format:check` | exit 0 (exit 1 at `1ba2d1c6a`; fixed by `d8666e2dd`, see below) |
| `yarn assert:comment-hygiene` | exit 0, 0 violations |
| `yarn assert:e2e-coverage-tags` | exit 0, 1018 tests in the default run, 6 of 6 tags |
| `yarn assert:a11y-scan-wiring` | exit 0, 0 violations |

## Defects found

- **`yarn format:check` red at `1ba2d1c6a`:** twelve generated pages under
  `apps/docs/src/routes/(content)/developers-guide/` (components `Input`, `ImagePart`, `MultilingualTextPart`,
  `MultipleTextPart`, `SelectMultiplePart`, `QuestionInput`, `RadioGroup`, `Select`, `EntityProfileFields`,
  `OpenAnswerField`, `RegistrationCodeField`, and the routing page) were committed unformatted by the operator commits
  `159142881`, `de9f601a3`, `d96392bea`, `656ffd9fa` and `63b6c44ad` (a double space after a colon, a self-closing
  tag on the last attribute line). Fixed by `prettier --write` on those files in `d8666e2dd`
  (`fix(206-13): format the generated component and routing pages`); every gate then re-run green on `d8666e2dd`.
  The docs app is not served by the E2E suite.
- The full run found none.

## The tree to deploy

`207-09`'s session 1 deploys this run's HEAD, `d8666e2dd`, or a later HEAD whose `apps/`, `packages/`, `tests/` and
`infra/` equal it (the commits after it change `.planning/` only). It supersedes `be0fb64ab` of `207-08-full-run.md`,
which predates F-01 and the commits since (`git diff --stat be0fb64ab d8666e2dd -- apps packages tests infra`: 266
files).
