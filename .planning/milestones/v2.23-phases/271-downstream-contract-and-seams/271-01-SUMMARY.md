---
phase: 271-downstream-contract-and-seams
plan: 01
subsystem: frontend-build
tags: [downstream, instance-overlay, turborepo, i18n, static-assets]
requires:
  - apps/frontend/instanceAssets.js (instanceAssetsDir)
  - apps/frontend/scripts/i18n/instanceMessages.ts (instanceInlangProject, validateInstanceMessages)
provides:
  - apps/frontend/instanceDir.js (instanceDir({ repoRoot, env }))
  - OPENVAA_INSTANCE_DIR honoured by the static and message overlay readers
  - Turborepo frontend build inputs instance/admin/**, tests/downstream-fixture/instance/** and env OPENVAA_INSTANCE_DIR
affects: [271-02, 271-03, 271-05, 271-06, 271-09, 271-10]
tech-stack:
  added: []
  patterns:
    - "one plain-JS resolver beside the Vite config, imported by every overlay reader"
    - "an optional `env` option (default process.env) so tests name the overlay without touching the process environment"
key-files:
  created:
    - apps/frontend/instanceDir.js
    - apps/frontend/instanceDir.test.ts
  modified:
    - apps/frontend/instanceAssets.js
    - apps/frontend/instanceAssets.test.ts
    - apps/frontend/paraglide.options.ts
    - apps/frontend/scripts/i18n/instanceMessages.ts
    - apps/frontend/scripts/i18n/instanceMessages.test.ts
    - apps/frontend/turbo.json
    - apps/frontend/tsconfig.json
    - packages/dev-seed/tests/turboBuildInputsGate.test.ts
decisions:
  - "instanceDir also refuses OPENVAA_INSTANCE_DIR naming the repository root itself (an overlay at the root would read admin/, messages/ and static/ from the root), with its own message"
  - "Naming the default directory explicitly (OPENVAA_INSTANCE_DIR=instance) is the default: its staticSettings.json is accepted"
  - "Overlay error labels are the overlay's path relative to the repository root (instance/messages/... by default, tests/downstream-fixture/instance/messages/... for the fixture)"
metrics:
  completed: 2026-12-18
  tasks: 2
  files: 10
---

# Phase 271 Plan 01: The overlay directory and the Turborepo inputs Summary

**Status: Pending operator review.**

One resolver, `apps/frontend/instanceDir.js#instanceDir({ repoRoot, env })`, now answers where a deployment's overlay lives: `<repo>/instance`, or the directory `OPENVAA_INSTANCE_DIR` names (absolute, or relative to the repository root). It refuses a directory outside the repository (Vite's dev server would answer 403 for it), the root itself, and a non-default directory holding `staticSettings.json` (the app-shared build would ignore it). `instanceAssetsDir` and the instance message validator (so `paraglide.options.ts`) read the overlay through it, and the frontend's Turborepo build hashes `instance/admin/**`, `tests/downstream-fixture/instance/**` and the variable.

## Answers applied (operator round Q1-Q19)

Every item is at ★; no non-★ box is ticked, so no stop and no located change applies. `271-OPERATOR-ROUND.md` itself was not edited.

| Item | Answer | Applied by |
|---|---|---|
| Q1 | ★ under the overlay directory only | 271-01..03 (this plan: the resolver) |
| Q2 | ★ one dispatcher route over virtual modules, eager imports | 271-02, 03, 04 |
| Q3 | ★ prefix `ext` | 271-02 (`ADMIN_ROUTE_PREFIX`), 04 |
| Q4 | ★ `load` + named `actions`, gated; `default` refused | 271-02 (server module renderer), 04 |
| Q5 | ★ `instance/admin/nav.json`, ≤ 12 entries | 271-02, 04, 05 |
| Q6 | ★ optional `ProjectSelection.svelte`; no upstream selection UI | 271-02, 04 |
| Q7 | ★ `ext.` top-level keys in `instance/messages/<locale>.json` | 271-05 |
| Q8 | ★ `t` accepts `` `ext.${string}` `` | 271-05 |
| Q9 | ★ optional `ext` settings member | 271-06 |
| Q10 | ★ `instance/static/ext/**` | 271-06 |
| Q11 | ★ `$extension` and `$extension-server` | 271-02 |
| Q12 | ★ `yarn assert:downstream-contract` in `lint:check` | 271-08 |
| Q13 | ★ `OPENVAA_INSTANCE_DIR` | 271-01 (this plan) |
| Q14 | ★ opt-in project `downstream-fixture` | 271-10, 12 |
| Q15 | ★ 265's deferred items fixed here | 271-04, 07 |
| Q16 | ★ no CI job | — |
| Q17 | ★ recovery gap out of this phase | — |
| Q18 | ★ nothing outside the Admin App | — |
| Q19 | ★ (ticked) pages compose `admin/lib/**` and their own directory | 271-02 Task 2, 03, 08, 09 |

## Tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Operator round; the overlay directory resolver | `08c791bbe` | `instanceDir.js`, `instanceDir.test.ts`, `tsconfig.json` |
| 2 | The readers switched to the resolver; Turborepo inputs | `da6701b09` | `instanceAssets.js` (+test), `paraglide.options.ts`, `scripts/i18n/instanceMessages.ts` (+test), `turbo.json`, `turboBuildInputsGate.test.ts` |

## Red first

- Task 1: `instanceDir.test.ts` failed to load (`./instanceDir.js` missing) before the module existed; 10/10 green after.
- Task 2: red before the change: `instanceAssets.test.ts > reads the static files of the directory OPENVAA_INSTANCE_DIR names instead of instance/static`, `instanceMessages.test.ts > instanceInlangProject with another overlay directory > reads the messages of the directory OPENVAA_INSTANCE_DIR names, and the error names that directory`, and in `turboBuildInputsGate.test.ts`: `reads instance/admin`, `reads the downstream fixture overlay`, `hashes OPENVAA_INSTANCE_DIR, which names the overlay directory`. All green after; every existing case unchanged and green.

## Gates

- `yarn vitest run instanceDir instanceAssets scripts/i18n` (frontend): 6 files, 78 tests green.
- `yarn workspace @openvaa/dev-seed vitest run turboBuildInputsGate`: 18/18.
- `yarn workspace @openvaa/frontend typecheck`: 0 errors.
- `yarn lint:check`: green (after `eslint --fix` sorted one import in `instanceMessages.ts`).
- `yarn format:check`: green.
- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`: 27/27 tasks green at plan start, after Task 1 and after Task 2.
- `yarn paraglide:compile` and `yarn workspace @openvaa/frontend build` with the variable unset: green (the Vite config loader and tsx load `instanceDir.js` through `paraglide.options.ts` and `kit.config.js`).
- E2E: targeted run skipped, ruling 2026-12-17. With the variable unset every reader reads the same directory as before. Projects 271-12's full run must show unchanged: every project (the overlay readers feed every page's messages and static assets).

## Acceptance grep

`grep -rn "'../../instance\|/instance/messages\|instance/static" apps/frontend/*.js apps/frontend/*.ts apps/frontend/scripts/i18n/*.ts | grep -v test` finds only TSDoc and comments that describe the overlay in its default name (`instanceAssets.js` lines 4, 8, 39, 41, 148, 167; `kit.config.js` 34). No reader composes the overlay path outside `instanceDir.js`. The remaining `'instance'` literal in `instanceAssets.js` (line ~155) is the layer label inside the fingerprint hash, not a path.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] `instanceDir.js` and its test added to the frontend `tsconfig.json` `files`**
- **Found during:** Task 1
- **Issue:** the frontend tsconfig lists every root-level module beside the Vite config (`instanceAssets.js` and its test among them) by name; without an entry the new test file would not be type-checked.
- **Fix:** two entries beside `instanceAssets.*`. `apps/frontend/tsconfig.json` is outside the plan's `files_modified`.
- **Commit:** `08c791bbe`

**2. [Rule 2] The repository root itself refused as an overlay directory**
- **Found during:** Task 1
- **Issue:** the interface named only "outside the root"; `OPENVAA_INSTANCE_DIR=.` would have made the repository root the overlay (its `messages/`, `static/`, `admin/`).
- **Fix:** refused with its own message; one test case.
- **Commit:** `08c791bbe`

**3. Signature extension:** `instanceAssetsDir` and `InstanceMessagesOptions` gained an optional `env` (default: the process environment) so the tests name the overlay without mutating `process.env`. Existing callers (`kit.config.js`, `paraglide.options.ts`) are unchanged.

## Known Stubs

None.

## Hand-over to 271-02

- `instanceDir.js` spells `OPENVAA_INSTANCE_DIR` as a module constant (`OVERLAY_DIR_VARIABLE`); 271-02 moves it into `extensionContract.js` and imports it.
- `apps/frontend/tsconfig.json` `files` lists root-level modules by name: `extensionContract.js` (and any root-level test) needs an entry there to be type-checked.

## Self-Check: PASSED

- FOUND: apps/frontend/instanceDir.js, apps/frontend/instanceDir.test.ts
- FOUND: commits 08c791bbe, da6701b09
