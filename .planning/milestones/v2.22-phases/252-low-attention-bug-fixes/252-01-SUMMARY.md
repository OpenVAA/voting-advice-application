---
phase: 252-low-attention-bug-fixes
plan: 01
subsystem: testing
tags: [dev-seed, emitters, supabase-url, template-validation]

requires:
  - phase: 251
    provides: the reference full run tests/e2e-runs/251-final (1029/1029)
provides:
  - a whitespace-only fixed-row external_id is refused with its field path
  - SupabaseAdminClient reads SUPABASE_URL at construction and throws naming it when unset or blank; no loopback default in packages/dev-seed/src
  - multiChoiceBoundsOf, and both multi-choice emitters (random and latent) inside the data model's selection bounds
affects: [252-06 todo closure, v2.20 restack of templates/default.ts]

tech-stack:
  added: []
  patterns:
    - "seed-side selection bounds come from @openvaa/data getEffectiveSelectionBounds, as the app's validator does"

key-files:
  created: []
  modified:
    - packages/dev-seed/src/template/schema.ts
    - packages/dev-seed/src/supabaseAdminClient.ts
    - packages/dev-seed/src/cli/cliEnv.ts
    - packages/dev-seed/src/cli/teardown.ts
    - packages/dev-seed/src/emitters/answers.ts
    - packages/dev-seed/src/emitters/latent/project.ts
    - packages/dev-seed/tests/template.test.ts
    - packages/dev-seed/tests/supabaseAdminClient.test.ts
    - packages/dev-seed/tests/cli/cliEnv.test.ts
    - packages/dev-seed/tests/localSupabaseUrl.test.ts
    - packages/dev-seed/tests/ensureProject.test.ts
    - packages/dev-seed/tests/emitters/answers.test.ts

key-decisions:
  - "multiChoiceBoundsOf mirrors MultipleChoiceCategoricalQuestion: a set minSelections below 1 counts as 1, defaults { min: 1, max: n }"
  - "pickMultipleChoiceIds draws the count with faker.number.int and takes a prefix of one faker.helpers.shuffle, so its faker reads depend only on the choice count (arrayElements' reads depend on the drawn count)"
  - "mapMultiCategorical keeps its dot > 0 rule and clamps the count into the bounds by dot-product rank, no extra draws"

patterns-established: []

requirements-completed: [SC-1, SC-6]

duration: 87min
completed: 2026-12-13
---

# Phase 252 Plan 01: dev-seed whitespace id, unset SUPABASE_URL, multi-choice bounds Summary

**The dev-seed template guard trims before its emptiness check, the admin client refuses an unset or blank SUPABASE_URL instead of falling back to loopback at import time, and both multi-choice emitters now honour minSelections/maxSelections through the data model's getEffectiveSelectionBounds.**

## Performance

- **Started:** 2026-12-13T21:13:30Z
- **Completed:** 2026-12-13T22:41Z
- **Tasks:** 3/3
- **Files modified:** 12

## Branch check (SC6)

At `b830cd9da`, checked against the merge base of each branch (`git diff $(git merge-base HEAD origin/<b>) origin/<b> -- <files>` and `git log --cherry-pick --right-only`):
- `feat/voter-production-readiness`: its only commit on these files, `424d5744f` (ranking questions), changes `answers.ts`, `latent/project.ts` and `tests/emitters/answers.test.ts`, and it is already in HEAD by content (`git diff HEAD origin/feat/voter-production-readiness -- packages/dev-seed/src/emitters packages/dev-seed/tests/emitters` is empty). No pending change.
- `feat/admin-content-editing`, `akita-ship-wip`, `feat/v2.18-contestant-production`: no own changes to any file edited here. A plain `git diff HEAD origin/<b>` shows differences only because those branches are behind HEAD.
- The three test files edited off-plan (`localSupabaseUrl.test.ts`, `ensureProject.test.ts`, `cli/cliEnv.test.ts`) are changed by no branch. No template file, `seed.ts` or `help.ts` was touched.

## Task Commits

1. **Task 1: whitespace external_id and unset SUPABASE_URL**: `fe07ed313`
2. **Task 2: multi-choice emitters honour their bounds**: `03ae30e93`
3. **Task 3: gates and targeted E2E**: no code commit (evidence below)

## Red, then green

- **D-04 whitespace id.** `a whitespace-only external_id is refused (spaces | a tab)`: 2 red at HEAD and 2 green after `externalId.trim() === ''`. Flip test: I reverted only the source line and both cases went red again (2 failed, 21 passed), then restored it.
- **D-05 SUPABASE_URL.** `throws naming SUPABASE_URL when no url is passed and the variable is unset | empty | blank` and `reads SUPABASE_URL when the constructor runs, not when the module loaded`: 4 red at HEAD and green after the change. `prefers an explicit url over the environment` passed both times. `describeCliError`'s `says SUPABASE_URL is not set when no URL is given`: 1 red, then green.
- **D-06 multi-choice.** 16 red at HEAD. These were 6 `multiChoiceBoundsOf` cases (not yet a function), 5 random-emitter cases (for 2-3: 179/500 out of bounds; for 1-1: 344/500) and 5 latent cases (for 2-3: 242/500). The latent "neither bound" case already passed at HEAD, as expected. All are green after the change. The full dev-seed suite has 1360/1360, including the determinism tests.

## Seeded output change (D-06)

I ran every built-in template (36) in memory with its pinned seed and overrides through `runPipeline`, before and after the change, using a scratch script. No database was used. The script ran twice before the change and gave the same output both times.
- **Changed:** only `default`, table `candidates`: the answers of 16 of 327 candidates to `seed_q_025` (`multipleChoiceCategorical`, `minSelections: 2, maxSelections: 3`). Before, the counts were {1: 16, 2: 279, 3: 32}; after, {2: 295, 3: 32}. The 16 one-choice answers were out of bounds. No other answer or table changed.
- **Unchanged:** `e2e/base`, every `perm-*`, `show-feedback-survey`, `smoke`, `load` and `load-served`. No E2E template changed, so no extra data-setup project was targeted.

## SUPABASE_URL reach in E2E and CI

- In the local root `.env` (after `openvaa-stack-up`), line 37 is `SUPABASE_URL=http://127.0.0.1:54321`. `tests/playwright.config.ts:13` runs `dotenv.config()`, and every run logged `injected env (29) from .env`. `tests/scripts/e2e-run.sh:74` defaults the variable for its own use.
- In CI, the `e2e-tests` job runs `cp .env.example .env`, and `.env.example:37` sets the variable. The dev-seed integration job exports `SUPABASE_URL=$API_URL`. The unit job has no Supabase, so the live tiers skip.

## Gates

`yarn build --filter=@openvaa/dev-seed...` passed. `yarn workspace @openvaa/dev-seed typecheck` exited 0. `yarn lint:check` was clean. `yarn format:check` reported "All matched files use Prettier code style!". The dev-seed unit suite also passed with `SUPABASE_URL` unset in the shell (1342/1342 at Task 1).

## Targeted E2E (against tests/e2e-runs/251-final)

| Run dir | Project | wrapper-exit | Result | Delta | Title pins |
|---|---|---|---|---|---|
| 252-01-voter-journey | voter-journey (+data-setup-base, teardown) | 0 | 5/5 expected | 0 per project | identical (3 projects) |
| 252-01-admin-access | admin-access | none (killed, 143) | incomplete, not evidence | – | – |
| 252-01-admin-access-2 | admin-access (dependency chain: 118 projects) | 0 | 872/872 expected, 41 min | 0 per project | identical (118 projects) |
| 252-01-admin-account-flows | admin-account-flows (+setup, teardown) | 0 | 27/27 expected (25 in the project) | 0 per project | identical (3 projects) |

The first admin-access run was not a test failure. My agent tool's 30-minute background limit stopped it at test 644 of 872, during a green run, with no red reported up to that point. That also interrupted the wrapper's stack restore, so I restored the stack with `openvaa-stack-up` and ran the project again under `252-01-admin-access-2` with a longer limit. The killed directory is kept and has no `wrapper-exit`. This means the plan's literal verify loop (`ls -d tests/e2e-runs/252-01-*`) stops on it; every complete run has `wrapper-exit` 0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Tests that relied on the removed default**
- **Found during:** Task 1
- **Issue:** With `SUPABASE_URL` unset (the CI unit job), `localSupabaseUrl.test.ts`'s no-argument constructor cases would throw. Its drift gate also read the removed `process.env.SUPABASE_URL ?? '...'` literal, so "client default literals yields at least one URL" failed.
- **Fix:** The constructor cases now stub `SUPABASE_URL`. The drift-gate source is now the URL in the client's unset-URL error message (`client unset-URL hint`). I corrected `ensureProject.test.ts`'s header comment, which described the default. `cli/cliEnv.test.ts`'s "names the local default URL" case is now the "not set" case.
- **Commit:** `fe07ed313`

**2. [Note] The plan's grep gate `SUPABASE_URL\s*(\?\?|\|\|)` hits `src/cli/load-accounts.ts:111`**
- That line is `env.SUPABASE_URL || env.PUBLIC_SUPABASE_URL`, which aliases the public variable and throws when both are unset. It is not a loopback default and is outside this plan's files, so I left it. No loopback default remains in `packages/dev-seed/src`. The only remaining loopback literals are help text, the Writer's format example and the new error message.

**3. [Rule 1] Fixed faker reads per question**
- `faker.helpers.arrayElements(choices, { min, max })` takes a number of reads that depends on the count it draws. I used `faker.number.int({ min, max })` plus one `faker.helpers.shuffle`, which takes a number of reads that depends only on the choice count, as D-06 asks.

## Known Stubs

None.

## Next Phase Readiness

Plan 06 closes the three todos. The v2.20 restack of `templates/default.ts` will see `seed_q_025` answers change for 16 candidates, which no E2E project seeds.

## Self-Check: PASSED
