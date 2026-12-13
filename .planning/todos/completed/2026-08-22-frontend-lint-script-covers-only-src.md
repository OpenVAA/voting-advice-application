---
created: '2026-08-22T00:00:00.000Z'
title: The frontend lint script lints only `src/` — five `apps/frontend/*` config files sit outside every lint gate
area: frontend
files:
  - apps/frontend/package.json
  - apps/frontend/eslint.config.mjs
source: Phase 143 (D-08)
tags: [frontend, dev-seed, tooling, improvement]
keywords: [eslint, lint-scope, config-files, lint-script, coverage, dev-seed, tests-dir]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
resolves_phase: 251
triage:
  date: 2026-12-13
  package: "frontend"
  app: "none"
  type: "ci-tooling"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Still eslint src/; quick win"
---

## Problem

`apps/frontend/package.json:10`, quoted verbatim:

```json
"lint": "eslint --flag v10_config_lookup_from_file src/",
```

The trailing `src/` is a **path argument**, and it is what limits the file set. Everything at
`apps/frontend/*` is therefore outside **every** lint gate — not merely outside the `svelte/store`
guard:

| File | Linted today |
| --- | --- |
| `apps/frontend/vite.config.ts` | no |
| `apps/frontend/vitest.config.ts` | no |
| `apps/frontend/svelte.config.js` | no |
| `apps/frontend/prettier.config.mjs` | no |
| `apps/frontend/eslint.config.mjs` | no |

The last one is worth pausing on: **the lint configuration is itself unlinted.**

## Why this is a lint-script-scope question, not a store-guard question

Phase 143's **D-05** widened the guard block's glob from `src/**/*.{ts,svelte}` to
`src/**/*.{ts,js,mjs,cjs,svelte}`, which is what let a `.js` file under `src/` be caught. **That change
does not move this line at all.** The guard glob is relative to the config's directory and selects
*within* whatever ESLint is asked to look at; the **script argument** decides what ESLint is asked to
look at in the first place. Widening the glob to `**/*` would still lint nothing outside `src/`.

Phase 143 measured this rather than assuming it: an ESLint probe against a virtual
`apps/frontend/vite.config.ts` path was **SILENT** while a control probe under `src/` **FIRED**, so the
silence is attributable to reach and not to a misconfigured probe.

## Solution

Widen the script's path argument — `eslint --flag v10_config_lookup_from_file .` — and then deal with
the fallout, which is the actual work:

1. **Expect the five files to red.** They have never been linted; some of the repo-wide rules (import
   ordering, `no-console`, unused vars) will have drifted there.
2. **Check the ignore list first.** `apps/frontend/eslint.config.mjs`'s `ignores` array (16 entries as
   of Phase 143, re-measured — `**/node_modules/**`, `**/dist/**`, `**/build/**`, `.svelte-kit`,
   generated Paraglide output, lockfiles, `src/app.html`, `src/error.html`, …) is written on the
   assumption that only `src/` is ever visited. Widening the argument makes several entries load-bearing
   for the first time.
3. **Do not "fix" this by adding exclusions.** Phase 143's SC-3 forbids silencing a site by broadening
   the exclusion list, and the same reasoning applies here: an exclusion added to make a newly-linted
   file green is indistinguishable from an exclusion added to hide a real finding.
4. Consider whether the root-level `eslint … tests` step in `yarn lint:check` has the same shape of hole
   for `tests/*` config files.

## Context

- **Source:** Phase 143 decision **D-08**, measured out of scope. The measurement, the probe run and the
  FIRING control are recorded in
  `.planning/phases/143-svelte-store-guard-app-wide-reach-fallout-triage/143-NEGATIVE-CONTROL-LEDGER.md`
  § Out of scope, measured (D-07 / D-08) and § Probe-apparatus control.
- **All numbers in this todo live in that ledger.** Cross-referenced rather than restated so nothing
  here can drift from its source.
- Related in kind to Phase 142.1's `format:check` finding — a gate whose reach is narrower than its name
  suggests stays green for reasons unrelated to the code being correct.
- Not scheduled: no `resolves_phase`.

## Merged from `2026-08-23-dev-seed-lint-script-covers-only-src.md` (2026-11-28)

Extend the fix to packages/dev-seed (tests/ holds ~46 unlinted spec files), and the 8 packages whose lint is also 'eslint src/'. Caution: keep the negctl-*.ts fixtures under tests/fixtures out of autofix, or check git diff on them afterwards; expect the warning baseline to move.

The merged todo is kept at `.planning/todos/completed/2026-08-23-dev-seed-lint-script-covers-only-src.md`.

## Resolution (phase 251, 2026-12-13)

The lint script is `eslint .` in apps/frontend (8d6d933e6) and in the ten packages that named only `src/`: app-shared, argument-condensation, core, data, dev-seed, dev-tools, filters, llm, matching and question-info (c9fc34c22). No `ignores` entry was added. The widening found 58 errors, all fixed:

- apps/frontend: 17, all in `scripts/flatten-current-codemod.mjs` (no-console 13, import-x/no-duplicates 2, simple-import-sort 1, quotes 1). Its report now goes through `process.stdout.write`. The dry-run output is byte-identical before and after (`cmp` on the default, `.ts`-glob and no-match runs, stdout and stderr). The root config files, `tools/`, `tests/` and the other scripts were already clean.
- packages/dev-seed: 41. The 14 autofixable ones are in c9fc34c22. In a4c237bde, 26 `func-style` sites became function declarations and the turbo dry-run rethrow carries `{ cause }`. `tests/fixtures` is unchanged. dev-seed unit tests: 82 files / 1336 tests passed both before and after.
- The other nine packages: 0 errors.

Red/green: before the change, a `var  unused = 1` planted in `apps/frontend/vite.config.ts` left `yarn workspace @openvaa/frontend lint` at exit 0. After it, the same plant exits 1 with `no-var` in vite.config.ts, and `turbo run lint` fails `@openvaa/frontend#lint`. The same holds for dev-seed with a plant in `tests/assets.test.ts`: exit 0 before, exit 1 after.

Step 4: root `lint:check` already runs `eslint tests` over all of `tests/`. Root `scripts/*.mjs` is outside every gate, and plan 251-04 records that scope.

