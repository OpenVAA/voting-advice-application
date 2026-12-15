---
phase: 253-tech-debt-test-hardening-and-close
plan: 04
subsystem: supabase Edge Functions (lint scope)
tags: [eslint, edge-functions, lint-check, turbo, ci-tooling]
requires: [253-03]
provides:
  - a lint script in @openvaa/supabase over supabase/functions, run by turbo run lint inside yarn lint:check
  - an Edge Functions tree with 0 ESLint errors
affects: [yarn lint:check, yarn lint:fix, account-access, contestant-admin, identity-callback, send-email]
tech-stack:
  added: []
  patterns: [a workspace lint script that resolves the root eslint.config.mjs from the workspace directory]
key-files:
  created: []
  modified:
    - apps/supabase/package.json
    - apps/supabase/supabase/functions/_shared/clients.ts
    - apps/supabase/supabase/functions/_shared/deploymentChecks.ts
    - apps/supabase/supabase/functions/_shared/deploymentChecks.test.ts
    - apps/supabase/supabase/functions/_shared/mailTemplates.ts
    - apps/supabase/supabase/functions/_shared/signInLink.test.ts
    - apps/supabase/supabase/functions/account-access/addressConfirmation.ts
    - apps/supabase/supabase/functions/account-access/addressConfirmation.test.ts
    - apps/supabase/supabase/functions/account-access/index.ts
    - apps/supabase/supabase/functions/account-access/linkIssue.ts
    - apps/supabase/supabase/functions/account-access/linkIssue.test.ts
    - apps/supabase/supabase/functions/contestant-admin/index.ts
    - apps/supabase/supabase/functions/contestant-admin/operations.ts
    - apps/supabase/supabase/functions/contestant-admin/operations.test.ts
    - apps/supabase/supabase/functions/identity-callback/index.ts
    - apps/supabase/supabase/functions/identity-callback/flowConformance.test.ts
    - apps/supabase/supabase/functions/identity-callback/verifyConfig.test.ts
    - apps/supabase/supabase/functions/send-email/index.ts
    - apps/supabase/supabase/functions/send-email/templateVars.test.ts
decisions:
  - The script is "lint": "eslint supabase/functions", in the workspace only; turbo.json and the root package.json are unchanged
  - The new line sits after lint:all, one unchanged line away from each line origin/akita-ship-wip's 4c43b4865 rewrites, so the D-13 merge stays clean (git merge-tree shows the same two conflicts, e2e-run.sh and yarn.lock, with and without this commit)
  - func-style rewrites turn each local arrow helper into a function declaration with the same body; record() keeps returning push()'s value
metrics:
  completed: 2026-12-14
  tasks: 2
  commits: 1
requirements-completed: [SC-2]
---

# Phase 253 Plan 04: Edge Functions lint scope Summary

`yarn lint:check` now lints the Edge Functions tree, through a `lint` script in `@openvaa/supabase` that `turbo run lint` runs. The tree's 33 ESLint errors are fixed without changing behaviour.

## Commits

| Task | Commit | What |
|---|---|---|
| 1 | `0de41f77a` | The `lint` script and the 33 fixes, in one commit (a red `lint:check` is never committed) |
| 2 | (this SUMMARY) | Targeted E2E, no code |

## Task 1: the lint script, red, then clean

Branch check (D-01), fetched 2026-12-14: `git log --cherry-pick --right-only HEAD...origin/<b> -- apps/supabase/package.json apps/supabase/supabase/functions turbo.json` is empty for v2.20, v2.21 and v2.18. `origin/akita-ship-wip` has moved since planning. Its new commit `4c43b4865` (stack slots) rewrites eight script lines of `apps/supabase/package.json` and touches nothing under `functions/`. So the edit there is one added line, placed so that it does not touch or sit next to akita's changed lines. `git merge-tree HEAD origin/akita-ship-wip` lists the same conflicts (`tests/scripts/e2e-run.sh`, `yarn.lock`) before and after this commit. `git status --short apps/supabase` was empty at the start.

**Red** (script added, no fixes yet):
- `yarn workspace @openvaa/supabase lint`: exit 1, 33 errors (22 fixable).
- `TURBO_FORCE=true yarn lint:check`: exit 1, `Failed: @openvaa/supabase#lint`, 33 errors.

**Fixes:** `eslint --fix` handled `simple-import-sort/imports`, `import-x/consistent-type-specifier-style` and `@typescript-eslint/array-type`. Prettier then reflowed the type imports that `--fix` wrote. The 11 `func-style` errors were fixed by hand: each local arrow helper became a function declaration with the same body. All of them are defined before they are used, and none uses `this`. No disable comment was added, and no export or name changed.

Errors per file, before and after:

| File | Before | After |
|---|---|---|
| `_shared/clients.ts` | 2 | 0 |
| `_shared/deploymentChecks.test.ts` | 2 | 0 |
| `_shared/deploymentChecks.ts` | 1 | 0 |
| `_shared/mailTemplates.ts` | 3 | 0 |
| `_shared/signInLink.test.ts` | 1 | 0 |
| `account-access/addressConfirmation.test.ts` | 5 | 0 |
| `account-access/addressConfirmation.ts` | 1 | 0 |
| `account-access/index.ts` | 3 | 0 |
| `account-access/linkIssue.test.ts` | 1 | 0 |
| `account-access/linkIssue.ts` | 1 | 0 |
| `contestant-admin/index.ts` | 1 | 0 |
| `contestant-admin/operations.test.ts` | 1 | 0 |
| `contestant-admin/operations.ts` | 1 | 0 |
| `identity-callback/flowConformance.test.ts` | 1 | 0 |
| `identity-callback/index.ts` | 3 | 0 |
| `identity-callback/verifyConfig.test.ts` | 1 | 0 |
| `send-email/index.ts` | 4 | 0 |
| `send-email/templateVars.test.ts` | 1 | 0 |
| **Total (18 files)** | **33** | **0** |

**Green:**
- `yarn workspace @openvaa/supabase lint`: exit 0.
- `yarn workspace @openvaa/supabase test:unit`: 43 files and 1797 tests passed, including both `flowConformance.test.ts` files.
- `yarn workspace @openvaa/supabase typecheck` (`deno check .`): exit 0.
- `TURBO_FORCE=true yarn lint:check`: exit 0, with `@openvaa/supabase:lint` forced to run.
- `yarn format:check`: exit 0.

**Negative control** (scratch edit, reverted): `recipient_user_ids: Array<string>` in `send-email/index.ts` was changed back to `string[]`. `TURBO_FORCE=true yarn lint:check` then exited 1, with `send-email/index.ts 13:23 @typescript-eslint/array-type` and `Failed: @openvaa/supabase#lint`. The file was restored from a copy, and the tree linted clean again before the commit.

## Task 2: targeted E2E

**Served projects.** The specs, fixtures and setups that reach the four functions were found by a grep for the function names, Mailpit, `mailedLink`, `/auth/confirm` and the mock OIDC issuer. They are: admin-account-flows, admin-contestants, invitation-landing, invitation-contract, candidate-mail, contestant-email-registration, contestant-password-recovery, contestant-code-registration, contestant-identity-provider (and its matrix), bank-auth, contestant-journey (with the passwordless-session setup) and perm-localisation-positive. 253-01 measured perm-closed-project's dependency chain at all 139 projects, so one run covers all of them.

| Run | Result |
|---|---|
| `253-04-perm-closed-project` (after the last code commit `0de41f77a`; worktree-status empty, and the edge runtime served `account-access` and the others from this checkout; 11:55-12:55Z) | wrapper-exit 0, restore ok, no void marker. `e2e-evidence.mjs` gives total 1034, passed 1034, failed 0, flaky 0, skipped 0, didNotRun 0 |

**Against `252-final-2`**, by (project, file, title) multiset: 139 projects in both runs. The only delta is the known +1 in invitation-landing (10 to 11), `a mailed link on the confirm page > when the page scripts fail to load, Continue posts the form itself and signs in`, from the 252 review fixes. Every other title is identical.

Per project, each equal to 252-final-2 except invitation-landing:

| Project | Tests |
|---|---|
| admin-account-flows | 25 |
| admin-contestants | 46 |
| invitation-landing | 11 (+1, known) |
| invitation-contract | 16 |
| candidate-mail | 3 |
| contestant-email-registration | 17 |
| contestant-password-recovery | 6 |
| contestant-code-registration | 6 |
| contestant-identity-provider | 34 |
| contestant-identity-provider-matrix | 14 |
| bank-auth | 14 |
| contestant-journey | 3 |
| perm-localisation-positive | 2 |
| perm-closed-project | 22 |

This plan adds no E2E test. The running sum stays at +1 (invitation-landing).

## Deviations from Plan

1. **File count.** The plan counted 33 errors in 19 files. The starting run at `4659615b1` found the same 33 errors, but in 18 files. All the errors the plan named were there.
2. **`--fix` also fixed `array-type`.** The research notes listed `@typescript-eslint/array-type` among the errors needing hand edits. `--fix` rewrote all four. Only the 11 `func-style` errors needed hand edits.
3. **Run choice.** The plan named `--project admin-access` plus each project outside its chain. One perm-closed-project run covers all 139 projects (as measured in 253-01), so it is the fewest runs. 253-02 and 253-03 used the same run.
4. **akita moved** (`4c43b4865` changes `apps/supabase/package.json`). The edit was kept to one line, and the merge was checked with `git merge-tree`. Nothing was blocked. The D-13 merge in the final plan takes the commit.

## Known Stubs

None.

## Self-Check: PASSED

- `apps/supabase/package.json` has `"lint": "eslint supabase/functions"`
- Commit `0de41f77a` is in `git log`
- `tests/e2e-runs/253-04-perm-closed-project/wrapper-exit` is `0`
