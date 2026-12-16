---
phase: 251-ci-speed-and-tooling
plan: 02
subsystem: tooling / lint
tags: [eslint, lint-scope, store-guard, dev-seed, codemod]
requires: [251-01]
provides:
  - "`eslint .` lint scripts in apps/frontend and ten packages (every file of the workspace linted)"
  - "store-guard self-test cases proving require('svelte/store') is caught by @typescript-eslint/no-require-imports"
affects: [apps/frontend, packages/*, packages/dev-seed/tests]
tech-stack:
  added: []
  patterns: ["CLI scripts print through process.stdout.write instead of disabling no-console"]
key-files:
  created: []
  modified:
    - apps/frontend/package.json
    - apps/frontend/scripts/flatten-current-codemod.mjs
    - apps/frontend/eslint.config.mjs
    - apps/frontend/src/lib/_guards/eslint-store-guard.test.ts
    - packages/{app-shared,argument-condensation,core,data,dev-seed,dev-tools,filters,llm,matching,question-info}/package.json
    - packages/dev-seed/scripts/download-portraits.ts
    - packages/dev-seed/tests/ (19 files)
decisions:
  - "Codemod output goes through a local `println` helper over process.stdout.write; the allowed console.error is kept"
  - "supabaseAdminClient.test.ts: import-x/first hoisted the SUT import; the comment now says vi.mock is hoisted by Vitest"
metrics:
  duration: ~40 min
  completed: 2026-12-13
  tasks: 3
  commits: 5
requirements-completed: [SC-4]
---

# Phase 251 Plan 02: Lint reach and the require() store-guard boundary Summary

Eleven lint scripts now lint their whole workspace. The 58 errors this exposed are fixed, and no `ignores` entry was added. The `svelte/store` guard's `require()` boundary is stated in the config and proven by six new self-test cases, which went red first.

## Commits

| Task | Commit | What |
| ---- | ------ | ---- |
| 1 | 8d6d933e6 | frontend `lint` → `eslint .`; codemod imports merged and sorted, report through `process.stdout.write` |
| 2 | c9fc34c22 | ten package `lint` scripts → `eslint .`; dev-seed autofix (14 errors) |
| 2 | a4c237bde | dev-seed: 26 `func-style` conversions, `preserve-caught-error` `{ cause }` |
| 3 | f99039336 | store-guard `require()` matrix (36 cases) + guard-block comment |
| 3 | f9bdf79ec | two todos moved to completed with `resolves_phase: 251` |

## Proofs

**Task 1 (frontend):**
- Red: `var  unused = 1` was planted in `apps/frontend/vite.config.ts`. `yarn workspace @openvaa/frontend lint` exited 0 and reported only the existing warning in `IdentityProviderGate.svelte.test.ts`.
- `eslint .` found 17 errors, all in `scripts/flatten-current-codemod.mjs`, matching the measurement. Under `src/` it found 0 errors, and no generated file was reached, so `ignores` is unchanged.
- The codemod was run before and after the edit three ways: the default dry-run, `--files 'apps/frontend/src/**/*.ts'`, and a no-match glob (exit 1, stderr). `cmp` found all five stdout/stderr captures identical.
- Green: with the same plant, lint exited 1 with `57:1 error Unexpected var … no-var` in vite.config.ts. `turbo run lint --filter=@openvaa/frontend` failed `@openvaa/frontend#lint`. After reverting the plant, lint exits 0.

**Task 2 (packages):**
- Red: a plant in `packages/dev-seed/tests/assets.test.ts` left `yarn workspace @openvaa/dev-seed lint` at exit 0, with 15 warnings, all existing ones under `src/`.
- `grep -l '"lint": "eslint src/"' packages/*/package.json` prints nothing. Nine packages exit 0 with 0 errors. dev-seed had 41 errors before (14 autofixable) and exits 0 after, with the same 15 existing `src/` warnings.
- `git diff --stat -- packages/dev-seed/tests/fixtures` is empty after `--fix`.
- No `it`/`test`/`describe` line changed (the `git diff -U0 | grep` check printed nothing).
- dev-seed `test:unit`: before, 82 files and 1336 tests passed with 0 skipped; after, the same. dev-seed `typecheck` (its include covers `tests/` and `scripts/`) exits 0.
- Green: the same plant now exits 1 with `no-var` in assets.test.ts. After reverting, lint exits 0.

**Task 3 (store guard):**
- Red: with `'@typescript-eslint/no-require-imports': 'off'` planted in the guard block, `vitest run eslint-store-guard` ran 3 failed / 33 passed. The three `fires … in a .cjs/.js/.ts file` cases failed, and the parse cases passed.
- Green: with the plant reverted, all 36 pass.
- The `eslint.config.mjs` diff adds one comment line above the guard block and changes no rule.
- Gates re-run: `yarn lint:check` exits 0. The frontend `test:unit` passes 453 files with 1 skipped, and 12199 tests with 33 skipped.
- `prettier --check` passes on every file changed in this plan.

## Coordination check

`git log merge-base..origin/<br> -- <plan files>` found:
- feat/voter-production-readiness (4 commits): `apps/frontend/package.json` and `packages/dev-seed/package.json` add a dependency each, not the `lint` line. In the dev-seed tests, `default-template.integration.test.ts` (lines 257-309), `latent/project.test.ts` (an insert at 184) and `templates/base.test.ts` (an import at 12 and an insert at 703+) are all away from the lines this plan touched (33-34; 16; 535-640). `emitters/answers.test.ts` and `default.test.ts` are not touched here.
- feat/admin-content-editing (5 commits): `tests/template/permittedKeys.test.ts` changes its import block (lines 4, 10, 24). This plan moves one `import type` line from 21 to after the `permittedKeys` import, a lint-only 2-line change. The other files that branch touches are not edited here.
- akita-ship-wip and feat/v2.18-contestant-production: none.
- `git merge-tree` of HEAD against each of the four branches reports no conflict in any file this plan changed. The only admin-branch conflicts were present before this plan (checked at 27c40176b).

**Restack note:** feat/admin-content-editing adds new dev-seed test files, such as `tests/interchange/*`, `tests/integration/interchange.integration.test.ts` and `*.type-test.ts`. After a restack, `eslint .` will lint them for the first time. Run `yarn workspace @openvaa/dev-seed lint` after the restack and fix any `func-style` and import-sort findings there.

## Deviations from Plan

1. **[Rule 1] A stale comment after autofix.** `import-x/first` moved `SupabaseAdminClient`'s import above `vi.mock`. Its comment said "Imported AFTER the vi.mock". It now says that Vitest hoists `vi.mock` above every import, which is why the tests pass unchanged.
2. **Codemod `console.error` kept.** The frontend config allows `console.error`, so the no-match error line was left as it was. Only the 13 flagged `console.log` calls go through the new `println` helper.
3. **Commit split for mixed files.** `supabaseAdminClient.test.ts` and `latent.schema.test.ts` had both autofix and manual edits. The autofix half is in c9fc34c22 and the `func-style` half in a4c237bde.

## Known Stubs

None.

## Self-Check: PASSED

All modified files exist, and commits 8d6d933e6, c9fc34c22, a4c237bde, f99039336 and f9bdf79ec are in `git log`.
