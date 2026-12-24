---
phase: 229
slug: milestone-close
status: executed
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-22
---

# Phase 229: Validation Strategy

> The shared contract of plans 229-02 to 229-11: how to run, which gates each plan owes, the expected test counts, where each parked test goes, and the accessibility matrix. Every plan reads this file first. Sources: 229-CONTEXT D-01..D-14 (override the research), 229-RESEARCH, 229-PATTERNS (corrects the research).

Short names used in all plans: `$PH` = `.planning/workstreams/voter-production/phases/229-milestone-close`, `$CHECK` = `.planning/workstreams/voter-production/phases/227-small-ports-and-settings/scripts/e2e_check.py`, `$BASE` = `tests/e2e-runs/229-01-admin-access-4` (1101 tests, green).

---

## Test infrastructure

| Property | Value |
|----------|-------|
| Framework | Vitest (unit), Playwright (E2E, visual). pgTAP and the schema are untouched by this phase |
| Config | workspace `vitest.config.ts` files, `tests/vitest.config.ts` (collects `tests/tests/utils/**/*.test.ts` only), `tests/playwright.config.ts` |
| Quick command | `yarn workspace <ws> vitest run <path>` |
| Host | 4 CPUs, one stack, one dev server port: **one plan at a time, one run at a time** |

## How to run

**R1. Before anything:** `openvaa-stack-up` from the repository root. No other session may be using the stack (`ss -ltnp | grep 5173`, `ls tests/e2e-runs -t | head`). In a shell without it, export `E2E_SLOW_HOST=1`.

**R2. Isolated runs, for red proofs and iteration.** `tests/playwright.config.ts` documents this at `PERM_CHAIN`: a perm project alone, without the 40-minute chain before it.

1. Build what the server and the seed read (`yarn build --filter=@openvaa/dev-seed --filter=@openvaa/app-shared`) after changing either.
2. Start one server in the background and keep it for the whole session: `PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2 yarn workspace @openvaa/frontend dev`.
3. For project `<p>`, three commands in this order, each with `--no-deps`: `--project=data-setup-<p>`, `--project=<p>`, `--project=data-teardown-<p>`. The form is `PLAYWRIGHT_JSON_OUTPUT_NAME=$PWD/tests/e2e-runs/<run>/results.json npx --no-install playwright test -c tests/playwright.config.ts --project=<p> --no-deps --reporter=list,json` for the spec; the setup and the teardown use `--reporter=list` alone and no output name, or they would overwrite the spec's `results.json`. Run the teardown even after a red run.
4. Stop the server you started, by its process id, before any wrapper run.

An isolated run gives the red proof and the first green. It never replaces R3.

**R3. Runs of record.** `flock -o "$HOME/.openvaa-e2e-v2.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<run> --no-db-reset --no-watch --project <p>`, once per project (the wrapper keeps only its last `--project`). Start long ones in the background with a timeout of 7200000 ms and wait for the exit; do not poll. The full run is started detached (plan 11). Exit 8 or `VOID-host-suspend.txt`: void, repeat under a new directory. Any other non-zero exit is a failure under the E2E Hard Rule: diagnose it, fix the cause, never retry until green, never skip or weaken a test.

**R4. Judging.** Green: `python3 $CHECK green <run> $BASE '<overrides>'`. Red: `python3 $CHECK red <run> '<json list of failing titles>'`, whose set must match exactly. `green` does not notice a project missing from the run, so also compare the total with the one the plan states. If a count here turns out wrong, find out why first; then correct this file in the same commit as the code and name the reason in the SUMMARY.

**R5. Red proof.** One named product edit per mutation, in the working tree only, never committed or staged. Mutations may be in place together only when each failing test can fail for its own reason alone; where one edit would hide another, run them apart, with `--grep` on the titles concerned to keep it short. The SUMMARY names for every failing test the edit **and the assertion that failed** (line and message), not only the title: a test that fails in its preparation has proven nothing. Undo each with an edit or `git restore --worktree -- <file>`, then `git diff --quiet -- apps packages` must hold before the green run. A test that stays green because it asserts an absence or a default is a control, and the SUMMARY names it.

**R6. Commits.** Small, conventional (`test(229-04): ...`), nothing pushed. Trailer, exactly:

```
Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_011oCVHX7M8xWqzMjcRMZokv
```

Only plans 08 and 11 push, and only by R7.

Stage files by name. Comments under `apps/`, `packages/`, `tests/` carry no history, plan numbers or decision ids.

**R7. Evidence push** (plans 08 and 11 only). A branch with the full history starts no CI run, because `.planning/` exceeds the path limit. So:

1. `git fetch origin main`; the tree outside `.planning/` is clean.
2. With a temporary `GIT_INDEX_FILE`: `git read-tree HEAD`, `git rm -r -q --cached .planning`, `git write-tree`; then `git commit-tree` with `origin/main` as the only parent and the trailer of R6.
3. Checks on that commit, all before the push:
   - `git ls-tree <c> .planning` is empty, and `git diff --quiet <c> HEAD -- . ':(exclude).planning'` holds.
   - Key files are an allowlist. `git ls-tree -r --name-only <c>`, filtered by `(^|/)\.env($|\.)|\.(pem|key|p12|pfx)$`, gives exactly `.env.example`, `apps/frontend/.env.example`, `apps/supabase/supabase/functions/.env.example`, `tests/tests/support/mock-oidc-cert.pem` and `tests/tests/support/mock-oidc-key.pem`. Any other match stops the push.
   - No value of a local `.env` is in the lines the commit adds to `origin/main`. Compare in a script that prints **variable names only**, never a value, for each value of 12 or more characters that `.env.example` does not hold. Four names match on 2026-12-22 because the values are committed test constants or the CLI's public local key: `PUBLIC_IDENTITY_PROVIDER_TYPE`, `IDENTITY_PROVIDER_TYPE`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `IDENTITY_PROVIDER_CLIENT_SECRET`. For these, `git grep -lF` must still find only test files. Any other name stops the push.
4. Push to the plan's `refs/heads/ci-evidence/229-*` name, never forced. A repeat gets a new number.
5. Read the runs of that SHA over GitHub's public REST API (`gh` is not signed in here). If none starts within ten minutes, find out why.

**After a product or test change that comes later than the final run**, for example from Kalle's walk: CLOSE-01 is open again and owes a new full run and a new evidence branch.

---

## Gates each plan owes

"Scoped" = Prettier and ESLint on the changed files, `yarn typecheck:tests` when `tests/` changed, `yarn workspace @openvaa/frontend check` when `apps/frontend` changed, `yarn assert:comment-hygiene`, and the vitest files or folders the plan names.

| Plan | Gates | E2E runs of record (R3), after its last code commit |
|------|-------|------------------------------|
| 02 | scoped | `perm-missing-nominations`; `voter-results-redraw`; `a11y-smoke`; `analytics-default-standalone` |
| 03 | scoped | contestant projects, by branch (see the plan) |
| 04 | scoped, dev-seed tests, `assert:a11y-scan-wiring`, `assert:e2e-coverage-tags` | `perm-question-weights` (its chain holds `perm-content-pages`) |
| 05 | scoped, the two asserts of 04 | `perm-org-matching`; `voter-results-redraw` and `a11y-smoke`, because product CSS changed |
| 06 | as 04, `yarn test:unit:tests` | `contestant-identity-provider-matrix` (its chain holds `perm-small-ports`, `voter-research-hooks` and the identity-provider projects not run since the merge); `analytics-default-standalone`; `analytics-consent-free` |
| 07 | as 04, `assert:video-webkit-wiring` | `perm-small-ports` (its chain holds every perm project the plan changes); `voter-nominations`; plus `voter-results-redraw` and `a11y-smoke` when product code changed |
| 08 | scoped, `lint:workflows`, docs generation, format and links, the repository-gate tests | none: no app or spec change. Early CI evidence |
| 09 | scoped | none: no app or spec change |
| 10 | **the complete set** | the ten projects not run since the merge; the visual container |
| 11 | none new | the full run; CI on the final evidence branch |

The complete set (plan 10 only): `yarn build`, `yarn lint:check`, `yarn format:check`, `yarn test:unit`, `yarn workspace @openvaa/frontend check`, `yarn lint:workflows`, docs links and generation, and the database gates plan 10 lists. If turbo drops `DENO_CERT` for the supabase workspace, run its lint and typecheck by hand with `DENO_CERT=/root/.ccr/ca-bundle.crt`, as in 223-15.

---

## Expected test counts

Default run, without `@probe`. The last full run is `223-close-perm-closed-project`: 1127 at 93191c052. Its data is not on this machine; `playwright test --list` at that commit reproduces it.

| Step | Per project | Change | Total |
|------|-------------|--------|-------|
| Last full run | | | 1127 |
| 224, 225, 226, 228 | none | 0 | 1127 |
| 227 | `perm-missing-nominations` 1 to 2 | +1 | 1128 |
| Base v2.21 and 229-01 | `admin-questions` +101, `admin-a11y-scan` +22, `perm-question-drafts` 7+2, `admin-access` +2, `admin-contestants` +2, `admin-nomination-review` +1 | +137 | 1265 (listed 2026-12-22) |
| 229-02 | `perm-missing-nominations` 2 to 4 | +2 | 1267 |
| 229-03 | none planned; a test it adds is recorded and added here | 0 | 1267 |
| 229-04 | `perm-content-pages` 6+2, `perm-question-weights` 7+2 | +17 | 1284 |
| 229-05 | `perm-org-matching` 3 to 15 | +12 | 1296 |
| 229-06 | `perm-small-ports` 8+2, `voter-research-hooks` 8 | +18 | 1314 |
| 229-07 | `perm-content-pages` 6 to 16, `perm-question-weights` 7 to 10, `perm-org-matching` 15 to 17, `perm-small-ports` 8 to 9, `perm-missing-nominations` 4 to 5, `perm-front-page` 12 to 14, `perm-question-video` 37 to 39, `perm-branding-editor` 15 to 16, `voter-nominations` 1 to 2 | +23 | 1337 |
| 229-09, fixes before plan 10 | `contestant-entity-selection` 48 to 50 | +2 | 1339 |
| 229-10 | `perm-question-weights` 10 to 12 | +2 | 1341 |
| Fix after plan 10 | `admin-questions` 101 to 102 | +1 | 1342 |
| 229-12, text contrast in every scan | `a11y-smoke` 26 to 30 | +4 | **1346** |

Totals of the chain runs: 02 `perm-missing-nominations` 629; 04 `perm-question-weights` 739; 05 `perm-org-matching` 734; 06 `contestant-identity-provider-matrix` 1179; 07 `perm-small-ports` 783.

"6+2" means six tests and one setup and one teardown.

`229-expected-overrides.json` holds the final count of every project that `$BASE` lacks or whose count changes. With `$BASE` it sums to 1346 over 166 projects.

Outside the default run: `analytics-consent-free` 5 to 9 (run total 11), `analytics-default-standalone` 26 to 34 (run total 36), `perm-question-video-webkit` 37 to 39 (CI only).

---

## Where each of the 46 parked tests goes (D-02)

The plan that adopts a test fills "Status" with the commit and the red and green run directories. No assertion may be lost; a merge says where each assertion went. Numbers are the parked titles' own.

| Parked | What it proves | Goes to | Plan | Status |
|--------|----------------|---------|------|--------|
| 224-1 | About image hero, Finnish replacement | `perm-content-pages.spec.ts` | 04 |  d60057f3b; red `229-04-red-perm-content-pages-<n>`, n = 1, 5; green `229-04-iso-perm-content-pages`, `229-04-perm-question-weights` |
| 224-2 | About trims sections; an override renders inert | same | 04 |  d60057f3b; red `229-04-red-perm-content-pages-<n>`, n = 1, 3, 4; green `229-04-iso-perm-content-pages`, `229-04-perm-question-weights` |
| 224-3 | Info with no hero and no dates | same | 04 |  d60057f3b; red `229-04-red-perm-content-pages-<n>`, n = 1, 4, 5; green `229-04-iso-perm-content-pages`, `229-04-perm-question-weights` |
| 224-4 | Intro video hero; `showSteps` | same | 04 |  d60057f3b; red `229-04-red-perm-content-pages-<n>`, n = 2; green `229-04-iso-perm-content-pages`, `229-04-perm-question-weights` |
| 224-5 | Results image hero | same | 04 |  d60057f3b; red `229-04-red-perm-content-pages-<n>`, n = 1; green `229-04-iso-perm-content-pages`, `229-04-perm-question-weights` |
| 224-6 | Results video hero across tabs and drawer | same | 04 |  d60057f3b; red `229-04-red-perm-content-pages-<n>`, n = 1, 3, 4; green `229-04-iso-perm-content-pages`, `229-04-perm-question-weights` |
| 225-1 | Weights off: arrows save, Enter advances | `perm-question-weights.spec.ts` | 04 |  d60057f3b; red `229-04-red-perm-question-weights-<n>`, n = 6, 8, 10; green `229-04-iso-perm-question-weights`, `229-04-perm-question-weights` |
| 225-2 | Weights on: intro step, Importance, no advance; gains a weights-on arrow step on the answer choices (225-VERIFICATION) | same | 04 |  d60057f3b; red `229-04-red-perm-question-weights-<n>`, n = 6, 7, 9; green `229-04-iso-perm-question-weights`, `229-04-perm-question-weights` |
| 225-3 | Overall and category score follow the weight | same | 04 |  d60057f3b; red `229-04-red-perm-question-weights-<n>`, n = 1; green `229-04-iso-perm-question-weights`, `229-04-perm-question-weights` |
| 225-4 | Entity page shows the non-default weight only | same | 04 |  d60057f3b; red `229-04-red-perm-question-weights-<n>`, n = 3; green `229-04-iso-perm-question-weights`, `229-04-perm-question-weights` |
| 225-5 | Delete and clear reset weights | same | 04 |  d60057f3b; red `229-04-red-perm-question-weights-<n>`, n = 4, 5; green `229-04-iso-perm-question-weights`, `229-04-perm-question-weights` |
| 225-6 | A tampered weight is the default | same | 04 |  d60057f3b; red `229-04-red-perm-question-weights-<n>`, n = 2; green `229-04-iso-perm-question-weights`, `229-04-perm-question-weights` |
| 225-7 | `autoAdvance: true` with weights on | same | 04 |  d60057f3b; red `229-04-red-perm-question-weights-<n>`, n = 8; green `229-04-iso-perm-question-weights`, `229-04-perm-question-weights` |
| 226-1 | Off by default | `perm-results-preview.spec.ts`, project `perm-org-matching` | 05 | 952c6a978; red `229-05-red-<n>`, n = 16; green `229-05-iso-perm-org-matching-4`, `229-05-perm-org-matching` |
| 226-2 | `numResults: 0` stays off | same | 05 | 952c6a978; red `229-05-red-<n>`, n = 16, 17; green `229-05-iso-perm-org-matching-4`, `229-05-perm-org-matching` |
| 226-3 | Latched opening, contents, no live region, re-rank | same | 05 | 952c6a978; red `229-05-red-<n>`, n = 1, 2, 8, 15; green `229-05-iso-perm-org-matching-4`, `229-05-perm-org-matching` |
| 226-4 | A weight change re-ranks | same | 05 | 952c6a978; red `229-05-red-<n>`, n = 1, 2, 9; green `229-05-iso-perm-org-matching-4`, `229-05-perm-org-matching` |
| 226-5 | `contents: []` | same | 05 | 952c6a978; red `229-05-red-<n>`, n = 1, 9, 10; green `229-05-iso-perm-org-matching-4`, `229-05-perm-org-matching` |
| 226-6 | Closed by default, lasting choice, clear | same | 05 | 952c6a978; red `229-05-red-<n>`, n = 1, 10, 11, 12, 14; green `229-05-iso-perm-org-matching-4`, `229-05-perm-org-matching` |
| 226-7 | Candidate drawer without fetch or remount | same | 05 | 952c6a978; red `229-05-red-<n>`, n = 1, 9, 11, 12, 13; green `229-05-iso-perm-org-matching-4`, `229-05-perm-org-matching` |
| 226-8 | Organization drawer, no members tab | same | 05 | 952c6a978; red `229-05-red-<n>`, n = 1, 4; green `229-05-iso-perm-org-matching-4`, `229-05-perm-org-matching` |
| 226-9 | View transitions | same | 05 | 952c6a978; red `229-05-red-<n>`, n = 1, 9, 10; green `229-05-iso-perm-org-matching-4`, `229-05-perm-org-matching` |
| 226-10 | Re-rank animation and reduced motion | same | 05 | 952c6a978; red `229-05-red-<n>`, n = 1, 2, 3; green `229-05-iso-perm-org-matching-4`, `229-05-perm-org-matching` |
| 226-11 | Axe, light and dark | same, **split into two tests** (light, dark) | 05 | 952c6a978; red `229-05-red-<n>`, n = 1, 11, hover-1 to hover-3; green `229-05-iso-perm-org-matching-4`, `229-05-perm-org-matching` |
| 227-el-1 | One election nominated: picker skipped; gains the election's name and info (D-06) | `perm-missing-nominations.spec.ts` | 02 | 966a5d212; red `229-02-red`; green `229-02-perm-missing-nominations` |
| 227-el-2 | Few-candidates note on the picker, with its axe scan | same | 02 | 966a5d212; red `229-02-red`; green `229-02-perm-missing-nominations` |
| 227-sp-1 | Nothing changes by default | `perm-small-ports.spec.ts` | 06 | 377d68900; red `229-06-red-small-ports-<n>`, n = 2, 3, 4, 5, 6; green `229-06-iso-perm-small-ports`, `229-06-contestant-identity-provider-matrix` |
| 227-sp-2 | Euclidean score | same | 06 | 377d68900; red `229-06-red-small-ports-<n>`, n = 1; green `229-06-iso-perm-small-ports`, `229-06-contestant-identity-provider-matrix` |
| 227-sp-3 | `directional` falls back to Manhattan | same | 06 | 377d68900; red `229-06-red-small-ports-<n>`, n = 7; green `229-06-iso-perm-small-ports`, `229-06-contestant-identity-provider-matrix` |
| 227-sp-4 | Results warn on the candidate tab only | same | 06 | 377d68900; red `229-06-red-small-ports-<n>`, n = 1, 2; green `229-06-iso-perm-small-ports`, `229-06-contestant-identity-provider-matrix` |
| 227-sp-5 | Constituency picker announces few candidates | same | 06 | 377d68900; red `229-06-red-small-ports-<n>`, n = 1, 2, 3, 4; green `229-06-iso-perm-small-ports`, `229-06-contestant-identity-provider-matrix` |
| 227-sp-6 | Question number after the tag | same | 06 | 377d68900; red `229-06-red-small-ports-<n>`, n = 1, 2, 4; green `229-06-iso-perm-small-ports`, `229-06-contestant-identity-provider-matrix` |
| 227-sp-7 | Pros and cons in the basic info | same | 06 | 377d68900; red `229-06-red-small-ports-<n>`, n = 1, 2; green `229-06-iso-perm-small-ports`, `229-06-contestant-identity-provider-matrix` |
| 227-sp-8 | Range labels | same | 06 | 377d68900; red `229-06-red-small-ports-<n>`, n = 1, 2; green `229-06-iso-perm-small-ports`, `229-06-contestant-identity-provider-matrix` |
| 228-1 | No parameters: nothing stored or sent | `voter-research-hooks.spec.ts` (also in `analytics-default-standalone`) | 06 | f4ae2fd6d; red `229-06-red-research-<n>`, n = 1, 8, 9; green `229-06-analytics-default-standalone`, `229-06-contestant-identity-provider-matrix` |
| 228-2 | A condition applies and goes on event batches | same | 06 | f4ae2fd6d; red `229-06-red-analytics-default-standalone`, `229-06-red-research-<n>`, n = 2; green `229-06-analytics-default-standalone`, `229-06-contestant-identity-provider-matrix` |
| 228-3 | Tracking id on event batches only | same | 06 | f4ae2fd6d; red `229-06-red-analytics-default-standalone`, `229-06-red-research-<n>`, n = 1, 3; green `229-06-analytics-default-standalone`, `229-06-contestant-identity-provider-matrix` |
| 228-4 | Both survive a reload | same | 06 | f4ae2fd6d; red `229-06-red-analytics-default-standalone`, `229-06-red-research-<n>`, n = 3; green `229-06-analytics-default-standalone`, `229-06-contestant-identity-provider-matrix` |
| 228-5 | Unknown condition, malformed id | same | 06 | f4ae2fd6d; red `229-06-red-analytics-default-standalone`, `229-06-red-research-<n>`, n = 2, 8; green `229-06-analytics-default-standalone`, `229-06-contestant-identity-provider-matrix` |
| 228-6 | Survey link | same | 06 | f4ae2fd6d; red `229-06-red-analytics-default-standalone`, `229-06-red-research-<n>`, n = 2; green `229-06-analytics-default-standalone`, `229-06-contestant-identity-provider-matrix` |
| 228-7 | Privacy page and axe | same | 06 | f4ae2fd6d; red `229-06-red-analytics-default-standalone`, `229-06-red-research-<n>`, n = 2; green `229-06-analytics-default-standalone`, `229-06-contestant-identity-provider-matrix` |
| 228-8 | Preview events | same | 06 | f4ae2fd6d; red `229-06-red-analytics-default-standalone`, `229-06-red-research-<n>`, n = 2, 3; green `229-06-analytics-default-standalone`, `229-06-contestant-identity-provider-matrix` |
| 228-free-1 | Sensitive event: tracking id, no visit id | `voter-research-hooks-free.spec.ts`, project `analytics-consent-free` | 06 | f4ae2fd6d; red `229-06-red-analytics-consent-free`, `229-06-red-research-<n>`, n = 5, 6, 7; green `229-06-analytics-consent-free` |
| 228-free-2 | Non-sensitive event: both | same | 06 | f4ae2fd6d; red `229-06-red-analytics-consent-free`, `229-06-red-research-<n>`, n = 5; green `229-06-analytics-consent-free` |
| 228-free-3 | Pageview-only: neither | same | 06 | f4ae2fd6d; red `229-06-red-research-<n>`, n = 5; green `229-06-analytics-consent-free` |
| 228-free-4 | Preview entity event: tracking id, no visit id | same | 06 | f4ae2fd6d; red `229-06-red-analytics-consent-free`, `229-06-red-research-<n>`, n = 6; green `229-06-analytics-consent-free` |

Sum: 6 + 7 + 11 + 2 + 8 + 8 + 4 = 46.

---

## Accessibility matrix (D-04, CLOSE-02)

"have" = canonical before this phase. "adopted" = through D-02. A quoted title = added by plan 07: the test's final title, after its project. Layout width does not depend on the colour scheme, so 320 px is asserted once unless a row says otherwise.

| Flow | Axe light | Axe dark | 320 px | Keyboard |
|------|-----------|----------|--------|----------|
| Front page | have (`a11y-smoke`, `perm-front-page`) | have | `perm-front-page`: "320 px: the steps, the partner logos and a wide publisher logo fit the screen" | `perm-front-page`: "keyboard: Tab walks the top bar in visual order, and Enter on Share copies the link and says so" |
| Top bar | have, as part of each page | have | have with a video; the front page's 320 px test, with a wide logo | the front page's keyboard test (walks the bar, presses Share, reads the status) |
| About, Info, Intro | `perm-content-pages`: "axe accessibility scan — about with an image hero", and the same for `info` and `intro` | the same three titles with "(dark)" | `perm-content-pages`: "320 px: About, Info, the intro and the results fit the screen" | `perm-content-pages`: "keyboard: Tab and Enter reach the source link and pass the intro; an arrow key switches the results tab, and Enter opens a card that Escape returns to" |
| Results with hero and ingress | `perm-content-pages`: "axe accessibility scan — results with an image hero" | the same title with "(dark)" | the same 320 px test as above | the same keyboard test as above |
| Results with one election's name | adopted (el-1) asserts text; the dark 320 px test scans it | `perm-missing-nominations`: "dark, 320 px: the election picker with its notes and the results with the name of one election pass axe and fit the screen" | the same test | nothing to operate |
| Video | have | `perm-question-video`: "axe finds no violations in dark with captions showing and with the settings dialog open" | have; `perm-question-video`: "phone: with captions at 200% every video control is drawn above the captions" | have |
| Weights | `perm-question-weights`: "axe accessibility scan — a question with a weight chosen" | the same title with "(dark)" | `perm-question-weights`: "320 px: the weight control and the entity's weight line fit the screen" | adopted (225-1, 225-2) |
| Live results | adopted (226-11) | adopted (226-11) | `perm-org-matching` (`perm-results-preview.spec.ts`): "320 px: the open preview and the drawer of one of its entities fit the screen" | the same spec: "keyboard: the toggle closes and opens the preview, and Enter on a chip opens a drawer that Escape returns from"; adopted 226-7 opens the chip by click and covers only Escape and the returned focus |
| Few-candidates notes, range labels | adopted | `perm-small-ports`: "dark, 320 px: the picker line, the results warning and the range labels pass axe and fit the screen"; the `perm-missing-nominations` dark 320 px test | the same two | nothing to operate |
| All nominations (shares `EntityCard`) | have | have | `voter-nominations`: "320 px: the entity cards fit the screen" | have |

Screenshots: every test named here attaches one, and the executor opens each and looks at it.

---

## Per-requirement verification

| Requirement | Behaviour | Type | Command | Plan |
|-------------|-----------|------|---------|------|
| CLOSE-01 | Whole suite green at the counts above | E2E | full run, `$CHECK green ... "$(cat $PH/229-expected-overrides.json)"`, total 1346, bound to the final commit | 11 |
| CLOSE-01 | Baselines from the pinned container | visual | `tests/scripts/visual-container.sh`; CI job `e2e-visual` | 10, 11 |
| CLOSE-01 | 46 parked tests adopted | E2E | table above; no `throwaway/*.spec.ts` left | 02, 04, 05, 06 |
| CLOSE-02 | Matrix above | E2E | projects of plan 07 | 07 |
| CLOSE-02 | iPhone and macOS Safari with VoiceOver | manual | `229-WALK.md`, **Kalle only** | 09 prepares |
| CLOSE-03 | Settings, D-06 and D-07 documented; skills | document, unit | `eventCatalogue.test.ts`, docs generation leaves no diff, links | 02, 08 |
| D-06 | Name and info | unit, E2E | `layout.svelte.test.ts`; `perm-missing-nominations` | 02 |
| D-07 | Outcomes and refusals | unit | `ShareAction.svelte.test.ts`, `src/lib/analytics` | 02 |
| D-11 | A variant's `servedEntityTypes` replaces the stored map | unit | `settings.test.ts` | 02 |
| D-08 | Cause fixed or evidence recorded | by branch | see plan 03 | 03 |

## Wave 0

Nothing to scaffold first. New datasets, fixtures and test ids are made by the plan whose tests need them.

## Manual only

Everything in `229-WALK.md`, which goes to Kalle as soon as plan 09 is done, while plans 10 and 11 run. A product or test change that comes out of the walk reopens CLOSE-01 (see R7). The iPhone's share sheet needs a secure address and is checked after deployment. Android with TalkBack and Windows screen readers are not covered (D-12). Translations are machine-written and not reviewed (D-10).

## Validation sign-off

- [x] Every task has an automated verify
- [x] Every new or adopted test is seen red once
- [x] No watch-mode flags
- [x] `nyquist_compliant: true`

**Approval:** planner, 2026-12-22. Kalle finished the walk on 2026-12-23.

## Final result

| Proof | Result |
| --- | --- |
| Full run `229-close-full`, 2026-12-23, head bf3a0b44a7, 85 minutes | 1342 of 1342; 166 projects at their expected counts; none skipped or flaky; wrapper exit 0; no void marker |
| CI run 51370768365, `ci-evidence/229-milestone-close` (f83a942591) | 12 of 12 jobs green; `e2e-tests` 65 of its 125 minutes; `e2e-visual` confirms the baselines |
| `229-close-consent-free`, outside the default run | 11 of 11 here, and 11 of 11 in the same CI run |

**Repeated after the contrast scan (c6b67618fd).** `229-close-full-2`: 1346 of 1346. CI run 51470865130: 11 of 12 jobs; `e2e-tests` 1320 passed, 1 failed, 25 did not run behind it. The failure, `invitation-landing.spec.ts:326`, is a wait of 10 s for a page whose scripts the test itself held back for 4 s by a timer: 7 s on an idle machine. CI's own timing could not be read, so that its load used up the rest is an inference. Fixed in the test: the press releases the scripts, 3 s idle and 4.6 s with the browser slowed threefold (`229-ci-hyd-measure`, `-measure-2`; red without the page's guard `229-ci-hyd-red-2`; green `229-ci-hyd-green-2`, 13 of 13). Both proofs are repeated on it.

**Final, on the code as it now stands (head 80037323d8, 2026-12-24).** `229-close-full-3`: 1346 of 1346, every project at its expected count, none skipped or flaky, wrapper exit 0, no void marker, 104 minutes. CI run 51489075786 on `ci-evidence/229-milestone-close-3`: 12 of 12 jobs green. https://github.com/OpenVAA/voting-advice-application/actions/runs/51489075786

For each pair, the run's head, the evidence commit and the branch are the same outside `.planning/`. First CI run: https://github.com/OpenVAA/voting-advice-application/actions/runs/51370768365
