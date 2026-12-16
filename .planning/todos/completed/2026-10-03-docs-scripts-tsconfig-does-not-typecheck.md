---
title: "`apps/docs/scripts/tsconfig.json` does not type-check and no gate runs it"
created: 2026-10-03
source_phase: 169-dependency-bump-to-latest-safe-versions
source_plan: 13
priority: low
suggested_phase: any docs-tooling slot
re_check_trigger: "any time; or before the next TypeScript major"
tags: [docs, tooling, improvement]
keywords: [docs, typescript, tsconfig, scripts, typecheck, deferred-item, docs-scripts, mdsvex, gate]
resolves_phase: 251
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "docs"
  app: "none"
  type: "tech-debt"
  type2: "ci-tooling"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Extend shared tsconfig and add to typecheck gate"
---

# Ungated docs-scripts tsconfig (169-02 deferred item)

`tsc -p apps/docs/scripts/tsconfig.json --noEmit` exits 2 under TypeScript 5.9.3 (`mdsvex/dist/main.d.ts`: cannot find
module `unified`) and under 6.0.3 (that error plus TS7016 for the untyped `../../mdsvex.config.js` import, because TS 6
turns `strict` on by default and this config sets none). The config does not extend `@openvaa/shared-config/ts`; the
docs `typecheck`/`check` scripts run `svelte-check --tsconfig ./tsconfig.json`, which does not include `scripts/`; the
scripts run through `tsx` (no type-check) and are green in every gate. Full detail:
`.planning/phases/169-dependency-bump-to-latest-safe-versions/deferred-items.md`.

**What to do (pick one):** bring `scripts/` under a gated type-check (extend the shared base, add `unified` types and a
declaration for `mdsvex.config.js`, add `tsc -p scripts/tsconfig.json --noEmit` to the docs `typecheck`), or delete the
config if nothing is meant to type-check the scripts.

## Resolution (phase 251, 2026-12-13)

Brought under the gate rather than deleted (commit 6fd9f856e). Before: `tsc -p scripts/tsconfig.json --noEmit` from `apps/docs` exited 2 with 6 errors (TS2307 `unified` inside mdsvex's declarations, TS7016 on `../../mdsvex.config.js` in `scripts/utils/links.ts`, and TS2339 plus 2x TS7031 in `generate-navigation-config.test.ts`).

- `apps/docs/scripts/tsconfig.json` now extends `@openvaa/shared-config/ts` (`noEmit`, `composite: false`, `declarationMap: false`). The base's `skipLibCheck` clears the `unified` error. Its `allowJs`/`checkJs` plus `../mdsvex.config.js` in `include` let the file's existing JSDoc type reach `links.ts`, so no `unified` types and no `.d.ts` were needed.
- The test narrows the `WorkingItem` union with `'children' in …` guards, with no cast.
- The docs `typecheck` is `yarn run check && tsc -p scripts/tsconfig.json --noEmit`. `check` is unchanged.

Proof: a `const n: number = 'x';` planted in `scripts/generate-route-map.ts` fails `yarn workspace @openvaa/docs typecheck` with TS2322. With the plant reverted it exits 0. `test:unit` passes, 8 files and 48 tests.
