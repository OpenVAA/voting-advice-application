---
title: The pre-commit hook's `eslint --fix` task is red on 37 of 44 `.mjs` files and aborts outright on `apps/docs` — pre-existing, and widened by the CFG-08 glob fix
created: 2026-08-29
updated: 2026-12-15
source_phase: 153-build-tooling-config-correctness
source_plan: 05
priority: medium
suggested_phase: future-build-tooling
resolves_phase: 254
tags: [tooling, bug]
keywords: [lint-staged, pre-commit, eslint, no-console, func-style, no-control-regex, apps-docs, ERR_INTERNAL_ASSERTION, v10_config_lookup_from_file, REVIEW-CFG-08, churn, mjs, config-lookup, husky]
github_issues: [756]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "repo"
  app: "none"
  type: "ci-tooling"
  type2: "bug"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Decided 2026-12-14 (operator ruling, phase 254 D-03): re-measure, then align. Re-measured: disagree on scope only. Resolved by plan 254-12: the hook lints by the repo-wide lint scopes"
---

# `eslint --fix` in the pre-commit hook is red on `.mjs`, and aborts on `apps/docs`

## Origin

Plan `153-05` fixed `.lintstagedrc.json`'s fused `mjssvelte` glob token (REVIEW-CFG-08), which
makes `.mjs` and `.svelte` files reachable by the pre-commit hook for the first time. Task 3
then measured, as instructed, what that newly-reached set actually needs — rather than
inheriting research's "zero churn" figure. The prettier half is genuinely zero. The **eslint**
half is not, and research never measured it: `153-RESEARCH.md § D.6`'s table carries an eslint
column filled in for exactly one row and `—` for all the others.

Filed rather than fixed because closing it requires semantic code changes (`no-console`,
`func-style`) across files owned by no plan, in a directory two sibling plans are actively
creating files in this wave, and plan 05's own constraints forbid a semantic change inside a
formatting commit. Full measurement:
`.planning/phases/153-build-tooling-config-correctness/153-CHURN-MEASUREMENT.md`.

## What was measured

At `d8f988704` on `integration/ship-12-squash`, 2026-08-29. Node v24.14.1, eslint 9.39.2.

`npx eslint --flag v10_config_lookup_from_file --fix-dry-run -f json <set>`:

| Set | files | `--fix` would rewrite | problems REMAINING after `--fix` |
|---|---|---|---|
| `.mjs` `scripts/**` | 9 | 5 | **28** — `no-console` 23, `func-style` 5 |
| `.mjs` `apps/frontend/**` | 4 | 2 | **21** — `no-console` 21 |
| `.mjs` `.planning/**` | 20 | 18 | **263** |
| `.mjs` `.claude/**` | 2 | 2 | **54** |
| `.mjs` `packages/**`, `tests/**`, root | 7 | 0 | 0 |
| `.mjs` `apps/docs/**` | 2 | — | **eslint aborts, exit 2** |
| `.svelte` `apps/frontend/**` | 170 | 0 | **0** |
| `.svelte` `apps/docs/**` | 16 | — | **eslint aborts, exit 2** |

Totals across `.mjs`: **27 files rewritten, 366 problems surviving the fix** — `no-console`
297, `func-style` 36, `no-control-regex` 26, `unused-imports/no-unused-vars` 7.

## The `apps/docs` abort, separately

```
$ npx eslint --flag v10_config_lookup_from_file apps/docs/src/lib/components/Author.svelte
Error [ERR_INTERNAL_ASSERTION]: This is caused by either a bug in Node.js or incorrect usage of Node.js internals.
    at loadCJSModuleWithModuleLoad (node:internal/modules/esm/translators:325:3)
    at async dynamicImportConfig (node_modules/eslint/lib/config/config-loader.js:186:17)
    at async loadConfigFile (node_modules/eslint/lib/config/config-loader.js:276:9)
EXIT=2

$ npx eslint apps/docs/src/lib/components/Author.svelte      # same file, no flag
  0:0  warning  File ignored because no matching configuration was supplied
EXIT=0
```

Node's ESM loader hits an internal assertion while dynamically importing
`apps/docs/eslint.config.js` — a five-line ESM file in a `"type": "module"` workspace. Only
the `v10_config_lookup_from_file` flag reaches it, because only that flag resolves a config
from the linted file's own directory. `.lintstagedrc.json`'s eslint task passes that flag.

## Why it is not a regression of plan 05

Measured over exactly the extensions the **pre-fix** glob already matched
(`html,js,jsx,cjs,ts,tsx,cts,mts,xml,yaml,yml`):

| Directory | files already matched | remaining after `--fix` |
|---|---|---|
| `tests/` | 166 | 1 |
| `.planning/` | 16 | 10 |
| `.claude/` | 17 | 5 |
| `scripts/` | 2 | 1 |
| `apps/docs/` | 22 | **aborts, exit 2 — already** |

The hook was already red for a population of files, and the `apps/docs` abort already fired on
`apps/docs/**/*.ts`. Plan 05 enlarges the affected population; it does not create the defect.
`yarn lint:check` is unaffected and stays green (22/22) because `turbo run lint` invokes each
workspace's own `lint` script, not `--flag v10_config_lookup_from_file` per file.

## Suggested action

1. Decide whether `.planning/**` and `.claude/**` should be in eslint's scope at all. They are
   in `.prettierignore` but have no eslint equivalent, and they account for 317 of the 366
   residual problems. An `ignores` entry in `eslint.config.mjs` for those two trees is a
   scoping decision, not a weakening of the gate — but it must be argued as such, not slipped
   in to turn a light green.
2. Fix or consciously accept the 49 in-bounds residual problems (`scripts/` 28,
   `apps/frontend/` 21) — almost all `no-console` in build/guard scripts whose whole job is to
   print. A targeted `no-console` override for `scripts/**` is the obvious candidate and is
   again a scoping decision to be argued.
3. Investigate the `apps/docs/eslint.config.js` import abort. Likely a Node v24.14.1
   CJS/ESM-interop bug rather than anything wrong with the config; worth an upstream
   reproduction. Until it is resolved, any commit staging an `apps/docs` file fails the hook.
4. Only after 1-3: re-run `153-CHURN-MEASUREMENT.md`'s command set and land the (then genuinely
   formatting-only) churn commit D-B3 anticipated.

## From GitHub issue #756 (2026-11-28)

[#756 build/fix: lint-staged does not use (folder-specific) eslint options](https://github.com/openvaa/voting-advice-application/issues/756)

GitHub issue #756 (2025) reports the same family: code that passes lint-staged's `eslint --fix` fails the repo-wide lint (folder-specific options not applied). With ESLint 10 the per-file config lookup is default, so re-measure whether the hook and `turbo run lint` now agree. Fallback idea from the issue: run the workspaces' own `lint:fix` in the pre-commit hook instead of lint-staged's eslint, with a cache (turbo) to avoid redundant runs.

## Re-measured on two guards (2026-12-02, phase 190.1.1 plan 06)

`npx eslint scripts/assert-auth-signup-closed.mjs scripts/assert-hosted-settings-parity.mjs` reports 14 errors, on lines that
phase did not change: `no-console` on the guards' stdout reports, `func-style`, one `quotes` and one `no-useless-assignment`.
No gate lints `scripts/*.mjs`. The `no-console` hits are the guards' intended output, so what is open is a decision on the lint
scope of `scripts/` and its console rule, not an edit of two files.

## Re-measured (phase 251, 2026-12-13)

Not stale, but narrower than when it was filed.

- **The `apps/docs` abort is gone.** `npx eslint apps/docs/src/lib/components/Author.svelte` exits 0. ESLint 10 looks configs up from the file by default, and lint-staged no longer passes the flag, so the ERR_INTERNAL_ASSERTION case no longer reproduces.
- **Still red, by tree** (`npx eslint -f json "<tree>/**/*.mjs" --no-warn-ignored`, error counts):

| Tree | Errors | Files with errors |
| ---- | ------ | ----------------- |
| `.planning/**/*.mjs` | 1033 | 84 of 84 (for example `.planning/archive/phase-103-current-handle-codemod.mjs`, 24) |
| `.claude/**/*.mjs` | 71 | 3 of 3 |
| `scripts/` | 295 | 30 (`quotes` 123, `no-console` 70, `func-style` 38, unused-imports 59, `import-x/first` 17, others 8; 184 autofixable) |

  The `scripts/` figure is 2 lower than the planner's 297 over 31 files, because phase 251 fixed the project-scoped-query fixtures' two errors and now lints them through `@openvaa/repo-gates`.
- **What is left is the scope decision in steps 1-2 above.** Should `.planning/**` and `.claude/**` be an `ignores` entry? Should `scripts/**` get a `no-console` override for guards whose output is their purpose? The autofix half of `scripts/` also has a known hazard: `scripts/fixtures/declared-imports` and `assert-no-candidate-app-names.input.ts` have `file:line` expected files that an autofix would shift. This is a ruling, not an edit, so the todo stays pending with `needs_decision: yes`.

## Left pending by phase 253 (2026-12-14)

`needs_decision: yes`: the milestone (v2.22, phases 250-253) was run at low attention and decided nothing that needs the operator, so this todo stays pending as it stands. Its earlier dated notes still hold. Phase 253 changed no `.mjs` file and no lint-staged configuration; it added a `lint` script to `@openvaa/supabase` over the Edge Functions tree (`.ts` only), which leaves this todo's `.mjs` scope as it was.

## Re-measured (phase 254, 2026-12-15)

ESLint 10.15.0, Node 24, at `136a2955d`. Every tracked file the hook's code glob matches (3008) was linted twice with `-f json`: once as the hook lints it (`eslint <file>` from the root, configuration looked up from the file), and once as `yarn lint:check` lints it (each workspace's `lint` script from the workspace's directory, plus the root's `eslint tests`). A file is red when it has at least one error. Columns: files matched; root `eslint` passes / fails; files the repo-wide lint covers; repo-wide fails; disagreements (root red but repo-wide green or not linted; root green but repo-wide red).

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

Examples of the 139 disagreements, with the rules the root `eslint` reports:

- `.planning`: `.planning/archive/phase-103-current-handle-codemod.mjs` (`func-style`, `import-x/no-duplicates`, `no-console`, `quotes`, `simple-import-sort/imports`, `unused-imports/no-unused-imports`); `.planning/archive/spike-009-store-codemod.mjs`; `.planning/spikes/024-derived-alias-stable-ref-skip/ctx.svelte.ts` (`@typescript-eslint/naming-convention`). Across the tree: `no-console` 86 files, `func-style` 70, `simple-import-sort/imports` 38.
- `.claude`: `.claude/skills/ship-review-stack/sources/hygiene-codemod.mjs` (`func-style`, `no-console`, `no-control-regex`, `quotes`, `simple-import-sort/imports`); `.claude/skills/openvaa-review/scripts/tests/fixtures/sample.ts` (`unused-imports/no-unused-imports`).
- `scripts`: `scripts/assert-comment-hygiene.mjs` (`func-style`, `no-console`, `quotes`, `simple-import-sort/imports`); `scripts/assert-adapter-casts.mjs` (`no-console`); `scripts/fixtures/declared-imports/src/index.ts` (`@typescript-eslint/naming-convention`, an expected-output fixture an autofix would disturb).
- `packages/supabase-types`: the generated `src/database.ts` (`@typescript-eslint/array-type`, autofixable: the hook rewrote generated types) and `src/index.ts` (`simple-import-sort/exports`).
- `apps/supabase/scripts/lint-schema.mjs` (`func-style`, `no-console`), outside the workspace's `supabase/functions` scope; `infra/scripts/load-check.test.ts` (`func-style`).

Within the files both sides lint, they agree file for file: no file is green under the root `eslint` and red under the repo-wide lint, and none is red on both sides with different errors. The `apps/docs` abort stays gone. The whole disagreement is scope: the hook lints and autofixes files no repo-wide lint covers.

**Verdict: disagree.**

## Resolution (phase 254, 2026-12-15)

- **Ruling (operator, D-03 of phase 254):** re-measure under ESLint 10; if the hook and the repo-wide lint (`turbo run lint` + `eslint tests`) still disagree, the hook runs the workspaces' own lint configuration on the staged files.
- **Measured verdict:** disagree (the table above). 139 tracked files are red under the hook's root `eslint` and lie outside every repo-wide lint scope; inside the scopes the two agree file for file.
- **What the hook does now:** `.lintstagedrc.json` runs `node scripts/lint-staged-eslint.mjs` after `prettier --write` for the code glob. The runner reads every workspace's `lint` script (`eslint <paths>` only; any other form throws, naming the workspace) and the `eslint <paths>` commands of the root `lint:check`, maps each staged file to the scope that contains it, runs `eslint --fix --no-warn-ignored` once per scope from that scope's directory, and leaves a file no scope contains untouched. A file that passes the hook passes `yarn lint:check`, and a file `yarn lint:check` rejects is rejected by the hook. Proven with `yarn lint-staged --no-stash` on staged files: a copy of `.planning/archive/phase-103-current-handle-codemod.mjs` (24 root errors) passes and stays byte-identical; a frontend file importing `@supabase/supabase-js` fails with the frontend configuration's `no-restricted-imports`; a frontend file with `string[]` is fixed to `Array<string>` and passes. Cases: `scripts/tests/lintStagedEslint.test.ts`.
- **Steps 1-3:** answered by the hook following the repo-wide lint's scopes. `.planning/**`, `.claude/**`, `scripts/**` outside `fixtures/project-scoped-queries`, `packages/supabase-types`, `infra/` and `apps/supabase/scripts` stay unlinted, as in `yarn lint:check`, and the hook no longer autofixes them (the `scripts/fixtures` expected-output files and the generated Supabase types included). No lint rule or scope changed. The `apps/docs` abort of step 3 no longer reproduces. Step 4's churn commit has nothing left to land.
- **Bringing a tree into scope** (for example `scripts/*.mjs` with a `no-console` override) is a separate decision: it means giving that tree a lint script, after which the hook follows it with no further change.

Closed at the phase's end (2026-12-15): the full run `tests/e2e-runs/254-final` (head `885457405`) is green, 1034/1034 in 139 projects, with the same test identities as `253-final`.
