---
phase: 254-milestone-code-debt
plan: 12
subsystem: tooling
tags: [lint-staged, pre-commit, eslint, husky, lint-scope]
requires:
  - phase: 254-11
    provides: the running E2E expectation (1034 tests, 139 projects, deltas 0)
provides:
  - "the per-tree measurement of the pre-commit ESLint hook against yarn lint:check under ESLint 10.15.0 (verdict: disagree, on scope only)"
  - "scripts/lint-staged-eslint.mjs: the hook lints a staged file through the repo-wide lint scope that contains it, from that scope's directory, and leaves every other file alone"
  - "scripts/tests/lintStagedEslint.test.ts: the scope cases, red first"
affects: [254-13]
tech-stack:
  added: []
  patterns: [the hook derives its lint scopes from the workspaces' lint scripts and the root lint:check, so it cannot drift from the repo-wide lint]
key-files:
  created:
    - scripts/lint-staged-eslint.mjs
    - scripts/tests/lintStagedEslint.test.ts
  modified:
    - .lintstagedrc.json
    - scripts/assert-unit-test-coverage.mjs
    - .planning/todos/pending/2026-08-29-153-pre-commit-eslint-red-on-mjs-and-apps-docs.md
key-decisions:
  - "Verdict: disagree. 139 tracked files are red under the hook's root eslint and covered by no repo-wide lint scope; within the scopes the two agree file for file (0 root-green/repo-red, 0 both-red with different errors)"
  - "The scopes are read, not listed: every workspace's lint script (only the `eslint <paths>` form; any other form throws naming the workspace) plus the `eslint <paths>` commands of the root lint:check"
  - "ESLint runs with --fix --no-warn-ignored from the scope's directory, so a file the workspace config ignores is skipped silently, as `eslint .` skips it"
  - "No lint rule and no scope changed; bringing a tree into scope means giving it a lint script, which the hook then follows"
requirements-completed: [SC-4]
metrics:
  started: 2026-12-15T03:05Z
  completed: 2026-12-15
---

# Phase 254 Plan 12: the pre-commit ESLint hook follows the repo-wide lint Summary

**Under ESLint 10.15.0 the pre-commit hook's root `eslint --fix` and `yarn lint:check` still disagree, and only on scope. Of the 3008 tracked files the hook's code glob matches, 139 are red under the root `eslint` but covered by no repo-wide lint: 95 in `.planning`, 30 in `scripts`, 8 in `.claude`, 4 in `packages/supabase-types` (generated types the hook autofixed), 1 in `apps/supabase/scripts` and 1 in `infra`. Inside the scopes the two agree file for file. The hook now runs `scripts/lint-staged-eslint.mjs`, which reads the scopes from the workspaces' `lint` scripts and the root `lint:check`, lints each staged file with `eslint --fix` through the scope that contains it from that scope's directory, and leaves every other file alone. Its seven cases were red (module missing) and are green; on real staged files a 24-error `.planning` `.mjs` passes untouched, a frontend file with a banned import fails on the frontend config's rule, and a fixable frontend error is fixed. No served code changed, so no E2E run (D-16); deltas 0.**

## Tasks

| Task | Name | Commits |
|------|------|---------|
| 1 | re-measure the hook against the repo-wide lint | `ad77bfa43` |
| 2 | the hook lints by workspace scope | `2be587102` (red: the cases), `bb7130970` (the runner and the hook), `f916291c7` (a docblock the change made false) |
| 3 | the todo's resolution | `9e3b0b2e0` |

## Task 1: the measurement

ESLint 10.15.0, Node 24, at `136a2955d`. A scratch script (not committed) linted every tracked file matching `*.{html,js,jsx,cjs,mjs,svelte,ts,tsx,cts,mts,xml,yaml,yml}` (3008 files) twice with `-f json`: as the hook does (`eslint <files>` from the root, 68 s) and as `yarn lint:check` does (each workspace's `lint` script from its directory, then `eslint tests` from the root, 44 s). Red means at least one error.

| Tree | Matched | Root pass | Root fail | Repo-wide covers | Repo-wide fail | Root red, repo-wide not | Root green, repo-wide red |
| ---- | ------- | --------- | --------- | ---------------- | -------------- | ----------------------- | ------------------------- |
| root files | 5 | 5 | 0 | 0 | 0 | 0 | 0 |
| `.claude` | 68 | 60 | 8 | 0 | 0 | **8** | 0 |
| `.github` | 9 | 9 | 0 | 0 | 0 | 0 | 0 |
| `.planning` | 129 | 34 | 95 | 0 | 0 | **95** | 0 |
| `.yarn` | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| `apps/docs` | 77 | 77 | 0 | 76 | 0 | 0 | 0 |
| `apps/frontend` | 1523 | 1523 | 0 | 1521 | 0 | 0 | 0 |
| `apps/supabase` | 90 | 89 | 1 | 84 | 0 | **1** | 0 |
| `infra` | 44 | 43 | 1 | 0 | 0 | **1** | 0 |
| `packages/*` with a `lint` script (10) | 622 | 622 | 0 | 590 | 0 | 0 | 0 |
| `packages/shared-config` | 2 | 2 | 0 | 0 | 0 | 0 | 0 |
| `packages/supabase-types` | 5 | 1 | 4 | 0 | 0 | **4** | 0 |
| `scripts` | 71 | 41 | 30 | 4 | 0 | **30** | 0 |
| `tests` | 362 | 362 | 0 | 360 | 0 | 0 | 0 |

A third count, files red on both sides with different errors, is 0 in every tree. Examples and rules per tree are in the todo's `## Re-measured (phase 254, 2026-12-15)`. The rules are mostly `no-console`, `func-style`, `simple-import-sort/imports` and `quotes` in `.planning`, `.claude` and `scripts`. In `packages/supabase-types/src/database.ts`, generated, the hit is an autofixable `@typescript-eslint/array-type`. `scripts/fixtures/declared-imports/src/index.ts` is an expected-output fixture.

**Verdict: disagree** (the hook lints and autofixes trees no repo-wide lint covers).

## Task 2: the runner

`scripts/lint-staged-eslint.mjs` (ESM, Node built-ins, TSDoc; itself in no lint scope, so the hook does not lint it, and root `eslint` passes it):
- `readLintScopes(rootDir)`: the root `package.json` `workspaces` (literal or `dir/*`), each workspace's `lint` script parsed as `eslint <paths>`, and the `eslint <paths>` commands among the root `lint:check`'s `&&` parts as the scope `(root lint:check)` in `''`. A script of any other form throws, naming the workspace.
- `scopeFor(path, scopes)`: the scope with the deepest directory that contains the path and one of whose paths contains it, with the path made relative to that directory; `undefined` otherwise. Prefixes are matched on whole segments (`apps/frontend-old` and `tests-old` are outside).
- The CLI groups lint-staged's paths by scope and runs the nearest `node_modules/.bin/eslint` with `--fix --no-warn-ignored <paths>` once per scope, `cwd` the scope's directory; exit 1 if any run fails.

`.lintstagedrc.json`: the code glob runs `prettier --write`, then `node scripts/lint-staged-eslint.mjs`; the second glob is unchanged.

**Red, then green.** `scripts/tests/lintStagedEslint.test.ts` at `2be587102` failed to load (`../lint-staged-eslint.mjs` missing); at `bb7130970` its 7 cases pass:
- the frontend file maps to `@openvaa/frontend`, cwd `apps/frontend`, path `src/x.ts`;
- an Edge Function maps to `@openvaa/supabase`, and `apps/supabase/scripts/lint-schema.mjs` to no scope;
- `scripts/fixtures/project-scoped-queries/x.ts` maps to `@openvaa/repo-gates`; `scripts/assert-x.mjs`, `scripts/fixtures/declared-imports/x.ts`, `.planning/x.mjs`, `.claude/x.mjs` and `eslint.config.mjs` map to no scope;
- `tests/tests/specs/x.spec.ts` maps to the root scope;
- sibling prefixes are outside;
- a synthetic tree's scopes are read, including two root `eslint` paths and a workspace without a `lint` script;
- `eslint --max-warnings 0 .` throws naming `@x/odd`.

**Real staged files** (`yarn lint-staged --no-stash`, the hook's command; nothing else staged; the probes were unstaged and deleted afterwards):

| Staged | Root `eslint` alone | Hook result |
|--------|---------------------|-------------|
| `.planning/archive/zz-lint-proof.mjs`, a copy of `phase-103-current-handle-codemod.mjs` | 24 errors | passes, file byte-identical (no autofix outside a scope) |
| `apps/frontend/src/lib/utils/zzLintProof.ts` importing `@supabase/supabase-js` | (same rule) | fails: `no-restricted-imports` "Supabase packages are banned outside the adapter…" from the frontend config, `ESLint failed for @openvaa/frontend (in apps/frontend)` |
| the same file holding `export const list: string[] = [];` | `@typescript-eslint/array-type` | passes, file rewritten to `Array<string>` |

**Gates.** `scripts` vitest 16 files, 375 passed and 1 skipped (the skip is the existing `appNameGuardUnreadable` case); `yarn workspace @openvaa/repo-gates typecheck` exit 0; `yarn format:check` exit 0; `yarn lint:check` exit 0.

## Task 3: the todo

The todo carries `## Resolution (phase 254, 2026-12-15)`: the ruling (D-03), the verdict, what the hook does now with the three proofs, and what steps 1-4 become. `.planning/**`, `.claude/**`, `scripts/**` outside the linted fixtures, `packages/supabase-types`, `infra/` and `apps/supabase/scripts` stay unlinted, as in `yarn lint:check`, and the hook no longer autofixes them. `needs_decision: no`, with the ruling's date in `note`. It stays in `pending/`, like plan 11's todo; phase 254's close moves the closed todos.

## E2E

None. The plan changes no route, helper, spec or fixture of the suite. It changes the pre-commit configuration, a repository script, its test and a docblock (D-16). Per-project and title deltas are 0. The running expectation stays 1034 tests in 139 projects, as in `253-final` and plans 01-11.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A docblock the change made false**
- **Found during:** Task 2
- **Issue:** `scripts/assert-unit-test-coverage.mjs`'s header said the file "IS linted on commit … through lint-staged", with a historical note on a commit hash. Under the new hook no scope covers it, so the statement became false.
- **Fix:** It now says that no lint scope covers the file, so neither `yarn lint:check` nor the hook lints it, and that Prettier formats it. The historical narrative was dropped (comment hygiene).
- **Files modified:** `scripts/assert-unit-test-coverage.mjs`
- **Commit:** `f916291c7`

### Process notes

- **The hook is not installed in this checkout.** `core.hooksPath` is unset and `.husky/_` does not exist, because `prepare: husky` has not run here. So `git commit` does not run `.husky/pre-commit`. A first proof by `git commit` went through instead of being refused. It was undone at once with `git reset --soft HEAD~1`, never pushed, and its probe files were deleted. The proofs above call `yarn lint-staged`, the hook's own command, directly. No commit here was made with `--no-verify`. The hook's absence is an environment fact, and installing it changes git config, so it was left to the operator.
- The scratch measurement's first summary grouped rule ids by the text before `@`, which blanked the scoped `@typescript-eslint/*` rules. Those files were read again by hand, and the todo names their rules.

## Known Stubs

None.

## Threat Flags

None. T-254-26 is mitigated: autofix runs only inside a scope, and the `.planning` probe stayed byte-identical. T-254-27 is mitigated: the hook follows the scopes CI enforces, shown on a rejected file and a passing one.

## Self-Check: PASSED

- `scripts/lint-staged-eslint.mjs`, `scripts/tests/lintStagedEslint.test.ts`: present.
- Commits `ad77bfa43`, `2be587102`, `bb7130970`, `f916291c7`, `9e3b0b2e0`: present in `git log`.
- `grep -q lint-staged-eslint .lintstagedrc.json` and the todo's two section headings: present.
