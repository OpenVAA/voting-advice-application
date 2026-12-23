---
phase: 271-downstream-contract-and-seams
plan: 03
subsystem: frontend-build
tags: [downstream, admin-extension, vite-plugin, virtual-modules, server-only, tailwind]
requires:
  - apps/frontend/scripts/extension/adminExtension.ts (271-02)
  - apps/frontend/instanceDir.js (271-01)
provides:
  - apps/frontend/vite.adminExtension.ts (adminExtension, ADMIN_EXTENSION_PLUGIN_NAME)
  - virtual:openvaa/admin-extension-nav, virtual:openvaa/admin-extension, virtual:openvaa/admin-extension-server (served; declared in src/lib/extension/virtual.d.ts; stubbed in vitest)
affects: [271-04, 271-05, 271-08, 271-09, 271-10]
tech-stack:
  added: []
  patterns:
    - "client-environment refusal keyed on this.environment.config.consumer, falling back to !options.ssr"
    - "programmatic vite build() in a unit test, scratch overlay under apps/frontend/node_modules/.cache"
key-files:
  created:
    - apps/frontend/vite.adminExtension.ts
    - apps/frontend/vite.adminExtension.test.ts
    - apps/frontend/src/lib/extension/virtual.d.ts
    - apps/frontend/src/lib/testing/__mocks__/admin-extension-nav.ts
    - apps/frontend/src/lib/testing/__mocks__/admin-extension.ts
    - apps/frontend/src/lib/testing/__mocks__/admin-extension-server.ts
  modified:
    - apps/frontend/vite.config.ts
    - apps/frontend/vitest.config.ts
    - apps/frontend/tsconfig.json
decisions:
  - "iconNames: the plugin imports ICONS from src/lib/components/icon/icons.ts through the config loader (the file has no imports), so the plugin's signature stays { repoRoot, appCssPath } plus an optional env"
  - "The scan runs in the config hook (not configResolved/buildStart), because server.fs.allow must be returned from config; a malformed overlay still fails at configuration load"
  - "The overlay's admin/ is added to server.fs.allow only when it exists (hand-over 1 of 271-02)"
  - "The resolveId refusal resolves only imports whose importer is inside admin/ or whose relative/absolute target is; every other route is caught by the load refusal, so ordinary client resolution is not doubled"
metrics:
  completed: 2026-12-18
  tasks: 2
  files: 9
---

# Phase 271 Plan 03: The admin-extension Vite plugin Summary

**Status: Pending operator review.**

`openvaa:admin-extension` scans the overlay's `admin/` when the Vite configuration loads and serves the three virtual modules from 271-02's renderers. With no `admin/` it answers empty modules, adds nothing to the configuration and leaves `app.css` unchanged, so the plain build is unchanged. When `admin/` exists the plugin does three more things. It adds the directory to `server.fs.allow`. It appends one `@source "<admin dir>"` line to `app.css`. In a client environment it refuses the server virtual module and every server-only overlay module (`*.server.*`, or anything under `server/`), naming the module and its importer. The plugin is `enforce: 'pre'` and sits immediately after `settingsTheme(...)` and before `tailwindcss()`, and a test asserts that order.

## Tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | The plugin, its three virtual modules and their stubs | `3339df25e` | `vite.adminExtension.ts` (+test), `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `src/lib/extension/virtual.d.ts`, three stubs under `src/lib/testing/__mocks__/` |
| 2 | Server-only overlay modules stay out of the client; the Tailwind source | `df6c8fa14` | `vite.adminExtension.ts` (+test) |

## Red first

- **Task 1:** `vite.adminExtension.test.ts` failed with `Cannot find module './vite.adminExtension'`. It went to 16/16 green: the three ids, their renderer texts and the empty overlay; the overlay variable followed; a malformed overlay refused at config; `server.fs.allow` with and without `admin/`; exactly one `@source` line, none without `admin/`, no other module transformed; `enforce: 'pre'`. The last case loads `vite.config.ts` with `loadConfigFromFile`, flattens the plugins and requires `openvaa:admin-extension` at `openvaa:settings-theme` + 1, before the first `@tailwindcss/vite*` plugin.
- **Task 2:** 13 new cases red before the refusal existed. The three build sub-cases failed because the build **resolved**: `promise resolved "'// ../../node_modules/svelte/src/inte…'" instead of rejecting`. A client build with no refusal bundles the overlay's server module, which is W-01 observed directly. After the refusal: 35/35 green.

## Planted control (Task 2)

With `isClient` forced to `false`, which disables the refusal, 13 cases went red. Among them were all three rejecting build sub-cases (`./page.server.ts`, `../../lib/q.server.ts`, `../../lib/server/r.ts`). The import-free build case stayed green. The plant was reverted by restoring a byte copy of the file, and 35/35 passed again.

## A3 (settled by hand; nothing committed)

The scratch overlay was `tests/e2e-runs/scratch-a3/instance/admin/` (gitignored), with `pages/probe/Page.svelte` importing `../../lib/Mark.svelte`. `Mark.svelte` used `class="outline-dashed"`, a class no upstream file uses (grep over `apps/frontend/src` and `packages/*/src` found none).

- `OPENVAA_INSTANCE_DIR=tests/e2e-runs/scratch-a3/instance yarn workspace @openvaa/frontend build`: green, and `.svelte-kit/output/client/_app/immutable/assets/0.*.css` held `.outline-dashed{--tw-outline-style:dashed;outline-style:dashed}`.
- The same build with the transform suppressed (a temporary edit, reverted): green, and no CSS asset held `outline-dashed`.
- **A3 holds:** Tailwind v4 does not see the overlay without the line, and with it a class used only in an `admin/lib/` component compiles. The scratch overlay was removed and the plain build rerun: green, no `outline-dashed`, `git status` clean.

## A4 (recorded false)

A4 is false, as checked in the kit 3.4.0 source. `node_modules/@sveltejs/kit/src/exports/vite/utils.js#is_server_only_path` returns `false` when `!id.startsWith(root + '/')`, so a module outside the Vite root is never server-only by path. The guard plugin (`plugins/guard.js`) consults only that function and the `$app/server` / `$app/env/private` ids. The plugin's own refusal is therefore the protection. The red build cases above show the consequence: without the refusal, the overlay's server modules were bundled into the client.

**Correction to RESEARCH A4's wording.** RESEARCH stated A4 as "SvelteKit's server-only rule refuses a module whose file name contains `.server.` in the client graph wherever the file lives". It should read: "SvelteKit's server-only rule applies only to modules under the Vite root (`apps/frontend`) outside `node_modules`. An overlay module is never covered, so `openvaa:admin-extension` refuses server-only overlay modules and the server virtual module in every client environment."

`$extension-server` (271-02 hand-over 4) resolves to `src/lib/server/extension/index.ts`. That file is inside the root and matches kit's `server_only_directory_pattern`, so kit's guard covers it. This was confirmed by reading the source, not by a build: the programmatic build here runs without the SvelteKit plugin.

## Gates

- `cd apps/frontend && yarn vitest run vite.adminExtension scripts/extension`: 83/83 (35 plugin cases, 48 scanner cases). The programmatic builds take about 100 ms each after the first.
- `yarn workspace @openvaa/frontend typecheck`: 0 errors (4864 files).
- `yarn workspace @openvaa/frontend build` (plain, no overlay `admin/`): green after each task.
- `yarn lint:check`: green, after one `func-style` fix in the test. `yarn format:check`: green.
- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`: 27/27 tasks green.
- E2E: the targeted run was skipped under the ruling of 2026-12-17. No route serves an overlay module yet, and with no overlay the build is unchanged. Projects 271-12's full run must show unchanged: all of them, since the plugin is on every build and dev server.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - hand-over of 271-02] `server.fs.allow`**
- **Issue:** 271-02 measured that SvelteKit's `server.fs.allow` list omits the overlay. Without it every downstream page module answers 403 in `vite dev` and fails to hydrate.
- **Fix:** the `config` hook returns `{ server: { fs: { allow: [admin dir] } } }` when `admin/` exists, and nothing otherwise. Vite concatenates it with kit's list. Two unit cases cover it. As a result the scan moved from `configResolved`/`buildStart` (the plan's interface) to `config`.
- **Commit:** `3339df25e`

**2. [Rule 3] An optional `env` option** on `adminExtension`, defaulting to `process.env`. The tests point the plugin at scratch overlays without touching the process environment. `ADMIN_EXTENSION_PLUGIN_NAME` is exported for the order test.

**3. [Rule 3] `tsconfig.json` `files`** lists `vite.adminExtension.ts` and its test (271-02 hand-over 7). The file is outside `files_modified`.

**4. Discretion:** the build case's scratch overlay is created under `apps/frontend/node_modules/.cache/admin-extension-build-*`. That location is inside the repository, so compiled components resolve `svelte` from the hoisted `node_modules`. It is gitignored and removed after each case. The load refusal names its importer from `getModuleInfo(id).importers[0]`, falling back to "an unknown module". Besides the page cases, a unit case covers an upstream module importing an overlay server module by absolute path.

## Known Stubs

The three `src/lib/testing/__mocks__/admin-extension*.ts` files are empty registries by design. They are vitest stand-ins, and 271-04's tests replace them with `vi.mock` where they need entries.

## Hand-over to 271-04 (and later)

1. Import `pages`/`actionNames`/`hasProjectSelection` from `virtual:openvaa/admin-extension-server` (server modules only), `pages` from `virtual:openvaa/admin-extension` (the dispatcher page only), and `nav`/`ProjectSelection` from `virtual:openvaa/admin-extension-nav` (`AdminNav`). Types come from `src/lib/extension/virtual.d.ts`.
2. Vitest resolves each id to an empty stub. To give a test entries, `vi.mock('<id>', () => ({ ... }))`, with `pages` as `Object.freeze(Object.assign(Object.create(null), {...}))`.
3. The dev server does not watch `admin/` for added or removed pages or `nav.json` changes: the scan is taken at configuration load, and the contract (271-08) should say a restart is needed. Edits to existing overlay modules hot-reload as usual.
4. The `default`-action refusal and the `load`/`actions` checks run when the server virtual module is evaluated (271-02). In `vite dev` that happens on the first Admin request that imports it.

## Self-Check: PASSED

- FOUND: apps/frontend/vite.adminExtension.ts, apps/frontend/vite.adminExtension.test.ts, apps/frontend/src/lib/extension/virtual.d.ts, apps/frontend/src/lib/testing/__mocks__/admin-extension{,-nav,-server}.ts
- FOUND: commits 3339df25e, df6c8fa14
