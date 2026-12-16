---
title: "TypeScript 7 is held on 6.0.3 because typescript-eslint and svelte-check do not admit it"
created: 2026-10-03
source_phase: 169-dependency-bump-to-latest-safe-versions
source_plan: 13
priority: low
suggested_phase: the next dependency phase after the trigger fires
re_check_trigger: "the first of typescript-eslint (8.74.0: >=4.8.4 <6.1.0), svelte-check (4.7.8: ^5.0.0 || ^6.0.0) and @sveltejs/kit (3.4.1: ^6.0.0) to publish a release whose typescript peer admits 7; then re-measure all three (measured 2026-11-30T17:26Z, phase 190.1 plan 09)"
re_checked: 2026-11-30
tags: [tooling, improvement]
keywords: [typescript-7, typescript-eslint, svelte-check, sveltekit-3, peer-dependencies, hold, D-16, D-06, dependency-bump]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "repo"
  app: "none"
  type: "tech-debt"
  size: M
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Blocked upstream; revisit at next dependency phase"
---

# TypeScript 7 held (D-16)

## Measured 2026-10-03T19:01Z

- Repository: `typescript` 6.0.3 (catalog `^6.0.3`; 169-02, `ebeaafa5c`). 6.0.3 is the newest 6.x.
- Registry: `latest` 7.0.2 (published 2026-07-08, so the age rule alone would admit it); `next` 7.1.0-dev.
- Blocking peers:
  - `typescript-eslint` / `@typescript-eslint/parser` / `@typescript-eslint/eslint-plugin` 8.71.0 (newest):
    `typescript: >=4.8.4 <6.1.0`.
  - `svelte-check` 4.7.6 (newest): `typescript: ^5.0.0 || ^6.0.0`.
  - `@sveltejs/kit` 3.0.0 (held itself, todo `2026-10-03-sveltekit-3-held-by-the-age-rule.md`): `typescript: ^6.0.0`.
- D-06 forbids `packageExtensions` or peer overrides to force it.

## Re-measured 2026-11-30T17:26Z (phase 190.1 plan 09, on plan 08's `TS7_HELD_BY=`)

- Repository: `typescript` 6.0.3, unchanged. Registry: `latest` 7.0.2, `beta` 7.1.0-beta, `next` 7.1.0-dev.20261129.1.
- Still blocking, newest releases read with `npm view <pkg> peerDependencies.typescript`:
  - `typescript-eslint` / `@typescript-eslint/parser` / `@typescript-eslint/eslint-plugin` 8.74.0:
    `>=4.8.4 <6.1.0`.
  - `svelte-check` 4.7.8: `^5.0.0 || ^6.0.0`.
  - `@sveltejs/kit` 3.4.1 (Kit 3 is taken by phase 190.1 plan 13; the tree's 2.70.3 takes `^5.3.3 || ^6.0.0`):
    `^6.0.0`.
- None of the three admits 7, so the hold stands. The trigger is the first of them to admit it: every one must
  before the bump, but the first one to move is when the others are worth reading again.

## What to do when the trigger fires

1. `npm view typescript-eslint peerDependencies` and `npm view svelte-check peerDependencies` (and Kit's) admit 7.
2. Bump the catalog `typescript`, run `yarn install` with no `YN0060`, then typecheck, `lint:check`, both svelte-checks,
   unit and build. Review TS 7's default changes against `tsconfig.base.json` as 169-02 did for 6.
