---
phase: 251-ci-speed-and-tooling
plan: 04
subsystem: tooling / gates
tags: [typecheck, lint, prettier, lint-staged, docs, guard-fixtures, todos]
requires: [251-03]
provides:
  - "apps/docs/scripts type-checked by the docs `typecheck` under the shared base config"
  - "the four project-scoped-query fixtures type-checked, linted (`@openvaa/repo-gates` lint) and formatted"
  - "`.sql` in lint-staged's prettier-only glob"
  - "dated re-measurements on the pre-commit-eslint and D-N1 todos"
affects: [apps/docs, scripts, .prettierignore, .lintstagedrc.json, .planning/todos]
tech-stack:
  added: []
  patterns: ["fixture shapes a guard reads keep a reasoned eslint-disable / prettier-ignore rather than being reformatted"]
key-files:
  created: []
  modified:
    - apps/docs/scripts/tsconfig.json
    - apps/docs/package.json
    - apps/docs/scripts/generate-navigation-config.test.ts
    - scripts/tsconfig.json
    - scripts/package.json
    - scripts/fixtures/project-scoped-queries/violation.fixture.ts
    - scripts/fixtures/project-scoped-queries/outside-boundary.violation.fixture.ts
    - scripts/fixtures/project-scoped-queries/outside-boundary.clean.fixture.ts
    - .prettierignore
    - .lintstagedrc.json
decisions:
  - "The docs scripts tsconfig also sets declarationMap: false, which the shared base's declarationMap requires once composite is off"
  - "mdsvex.config.js needed no .d.ts: including it under the base's allowJs/checkJs carries its JSDoc type to links.ts"
  - "The template-literal key in outside-boundary.violation.fixture.ts keeps an eslint-disable for `quotes` rather than taking the autofix, because that spelling is what the function exercises"
  - "Two destructures in violation.fixture.ts keep `// prettier-ignore`, because their line layout is the shape under test (projectScopingGate asserts the multi-line one spans lines)"
metrics:
  duration: ~30 min
  completed: 2026-12-13
  tasks: 3
  commits: 4
requirements-completed: [SC-4, SC-6]
---

# Phase 251 Plan 04: Small tooling gates Summary

This plan closes three small tooling gaps. The docs scripts now type-check under the shared base. The project-scoped-query guard fixtures are now type-checked, linted and formatted, with the guard's self-test output byte-identical before and after. Staged `.sql` files now run through prettier only. Two possibly-stale CI todos were re-measured and put back in pending with dated reasons.

## Commits

| Task | Commit | What |
| ---- | ------ | ---- |
| 1 | 6fd9f856e | docs scripts tsconfig on the shared base; `WorkingItem` narrowed; docs `typecheck` chains `tsc -p scripts/tsconfig.json --noEmit` |
| 2 | 26d5b4061 | fixtures in `scripts/tsconfig.json`; `@openvaa/repo-gates` `lint`; `.prettierignore` un-ignores `project-scoped-queries` only; fixtures formatted |
| 2 | d7de1cd2c | `.lintstagedrc.json`: `*.{css,json,md,sql}` |
| 3 | 99d0eca7a | three todos closed (`resolves_phase: 251`), two re-measured |

## Proofs

**Task 1 (docs scripts)**
- **Red:** `tsc -p scripts/tsconfig.json --noEmit` exited 2 with the 6 errors the planner measured: TS2307 `unified`, TS7016 on mdsvex.config.js, TS2339, and 2x TS7031.
- The shared base cleared 3 of them. The other 3 were in the test, which now narrows with `'children' in …` guards. The diff adds no `as`, no `any` and no ts-comment.
- **Planted error:** `const n: number = 'x';` in `scripts/generate-route-map.ts` made `yarn workspace @openvaa/docs typecheck` exit 2 with `scripts/generate-route-map.ts(164,7): error TS2322`. After reverting it, the command exits 0.
- `test:unit` passes 8 files and 48 tests. The edit adds and removes no tests.

**Task 2 (fixtures)**
- **Typecheck:** one error surfaced, TS2339 `auth` on `AnyClient` at violation.fixture.ts:166. It was fixed by declaring `auth: { getUser }` in the helper type. The call shape is unchanged.
- **Lint:** `eslint` found the 2 errors the planner measured. Both are on deliberate shapes the guard reads:
  - `no-this-alias` on `ownerAliasedClient`, which the guard must report.
  - `quotes` on `` locals.supabase[`functions`] ``, which the docblock says is "exercised here". The planner called this one fixable, but the autofix would remove the shape being tested.

  Both keep `eslint-disable-next-line <rule> -- <reason>`.
- **Lint red/green:** an unused `readFileSync` import planted in `clean.fixture.ts` made `yarn workspace @openvaa/repo-gates lint` exit 1 (`unused-imports/no-unused-imports`). After reverting it, the command exits 0.
- **Format:** `prettier --write` reformatted three statements. The first full run left the self-test output IDENTICAL, but `projectScopingGate` failed 1 of 121 tests: "destructuredAcrossLines must span lines to mean anything". Both destructures whose layout is the shape under test were restored and put under `// prettier-ignore`, each with a reason line above it. Prettier accepts only a bare `prettier-ignore` comment.
- **Self-test:** `diff` of the `--self-test` output before and after is empty. The summary reads 41 lines / 41 accesses, 0 / 8, 13 / 13 and 0 / 2. `projectScopingGate` passes 121/121, and the full guard reports 0 violations.
- **Ignore rules:** `prettier --file-info scripts/fixtures/assert-comment-hygiene.input.ts` gives `"ignored": true`, and so does a `declared-imports` fixture. `project-scoped-queries/clean.fixture.ts` gives `"ignored": false`.

**Task 2 (lint-staged)**, with only `scratch-lintstaged.sql` (`select   1 ;`) staged:
- **Red:** `→ lint-staged could not find any staged files matching configured tasks.` The file was unchanged.
- **Green:** the log shows `lint-staged:runParallelTasks: Running glob: *.{css,json,md,sql} — 1 file`, then `Running task: prettier --write`, then `✔ prettier --write`. `grep -c "Running task: eslint"` gives 0. The file became `select\n  1;`.
- The scratch file was unstaged and deleted. `git status` is clean of it. lint-staged's own `git stash create` left `git stash list` empty.

**Gates**
- `yarn typecheck` passes (25/25).
- `yarn lint:check` exits 0, and its turbo lint now includes `@openvaa/repo-gates:lint`.
- `yarn format:check` passes.
- Unit tests: repo-gates 14 files / 345 tests (+1 skipped), docs 8 / 48, dev-seed 82 / 1336.

**Task 3 re-measurements (2026-12-13)**
- **Pre-commit eslint todo:**
  - `eslint Author.svelte` exits 0, so the `apps/docs` abort is gone.
  - `.planning/**/*.mjs` has 1033 errors in 84 files; the phase-103 codemod alone has 24.
  - `.claude/**/*.mjs` has 71 errors in 3 files.
  - `scripts` has 295 errors in 30 files, 184 of them fixable. The planner measured 297 in 31; the fixtures' 2 are now fixed.
  - The todo stays pending with `needs_decision: yes`.
- **D-N1 todo:** `hygiene-grep-report.sh --assert-clean` exits 1 with 9 failing rows: 416 planning references + 364 ids = 780 occurrences in 170 files. Chaining it is deferred to a sweep phase, and the todo stays pending.

## Coordination check

For every file this plan edits, `git diff --name-only $(git merge-base HEAD origin/<br>) origin/<br> -- <files>` was empty for all four branches: origin/feat/voter-production-readiness, origin/feat/admin-content-editing, origin/akita-ship-wip and origin/feat/v2.18-contestant-production. **No overlaps.**

## Deviations from Plan

1. **[Rule 3] `declarationMap: false` in the docs scripts tsconfig.** The shared base sets `declarationMap`, which TS5069 rejects once `composite` is false. This follows the same precedent as `scripts/tsconfig.json` and plan 03's test configs.
2. **The `quotes` error was not autofixed.** The research notes called it fixable, but the autofix would have turned `` [`functions`] `` into `['functions']`, removing the spelling the function exists to exercise. It keeps a reasoned disable instead, as the notes prescribe for deliberate shapes.
3. **Two `// prettier-ignore` statements in violation.fixture.ts.** The self-test counts did not move under formatting, but the dev-seed gate's shape assertion did. Under step 5 the answer had to be written down, and it is written at each statement, not in the file header, because the rest of the file is formatted.
4. **`apps/docs/mdsvex.config.js` was not edited.** It was listed in `files_modified`, but including it in the program was enough.

## Known Stubs

None.

## Self-Check: PASSED

- All modified files exist.
- Commits 6fd9f856e, 26d5b4061, d7de1cd2c and 99d0eca7a are in `git log`.
- The three todos are in `.planning/todos/completed/` with `resolves_phase: 251`. The two re-measured todos are in pending with `possibly_stale: no`.
