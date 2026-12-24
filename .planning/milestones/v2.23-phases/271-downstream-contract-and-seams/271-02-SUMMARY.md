---
phase: 271-downstream-contract-and-seams
plan: 02
subsystem: frontend-build
tags: [downstream, extension-contract, public-modules, vite-alias, admin-extension, scanner]
requires:
  - apps/frontend/instanceDir.js (271-01)
provides:
  - apps/frontend/extensionContract.js (every reserved name; PUBLIC_MODULE_FILES added)
  - $extension (apps/frontend/src/lib/extension/index.ts) and $extension-server (apps/frontend/src/lib/server/extension/index.ts)
  - apps/frontend/vite.extensionAliases.ts (extensionAliases(frontendDir), used by vite.config.ts and vitest.config.ts)
  - apps/frontend/scripts/extension/adminExtension.ts (scanAdminExtension, isServerOnlyOverlayPath, renderNavModule, renderPagesModule, renderServerModule)
affects: [271-03, 271-04, 271-05, 271-08, 271-09]
tech-stack:
  added: []
  patterns:
    - "public import aliases as exact-match Vite resolve.alias regexes, shared by the Vite and vitest configurations"
    - "page registries emitted as Object.freeze(Object.assign(Object.create(null), {...}))"
key-files:
  created:
    - apps/frontend/extensionContract.js
    - apps/frontend/vite.extensionAliases.ts
    - apps/frontend/vite.extensionAliases.test.ts
    - apps/frontend/src/lib/extension/index.ts
    - apps/frontend/src/lib/extension/types.ts
    - apps/frontend/src/lib/server/extension/index.ts
    - apps/frontend/scripts/extension/adminExtension.ts
    - apps/frontend/scripts/extension/adminExtension.test.ts
  modified:
    - apps/frontend/instanceDir.js
    - apps/frontend/vite.config.ts
    - apps/frontend/vitest.config.ts
    - apps/frontend/tsconfig.json
    - apps/frontend/src/lib/api/adminWriter.ts
decisions:
  - "The aliases are Vite resolve.alias entries, not kit.config.js alias: SvelteKit 3.4.0 deprecates config.alias (warning config_option_deprecated_alias on every dev, build and svelte-check run; slated for removal), and subpath imports resolve only inside apps/frontend (the plan's written fallback, applied for this reason)"
  - "Each alias matches its name exactly (regex ^...$): $extension/<path> resolves nothing, and neither alias shadows the other"
  - "extensionContract.js also defines PUBLIC_MODULE_FILES (the two modules' paths), read by the aliases and available to the guard"
  - "$extension-server exports AdminWriter (the writer type), PendingTasksAcrossOutcome and PendingTasksAcrossQuery beside the planned names; they are re-exported from #lib/api/adminWriter.ts, because the adapter module itself is a restricted import"
  - "$extension exports each kit component's *Props type plus AdminColumn (to type table columns) and IconName; supporting types otherwise stay reachable through the *Props types"
  - "Scanner errors name absolute paths (the scanner knows only the overlay directory)"
metrics:
  completed: 2026-12-18
  tasks: 2
  files: 13
---

# Phase 271 Plan 02: Reserved names, public import modules and the scanner Summary

**Status: Pending operator review.**

`apps/frontend/extensionContract.js` now defines every name the downstream contract reserves, in one place. `$extension` and `$extension-server` are the two modules a downstream may import. They only re-export, and every export has TSDoc. They resolve through exact-match Vite aliases shared by the Vite and vitest configurations. `scanAdminExtension` validates a downstream's `instance/admin/` with the composition Q19 allows (`lib/**` plus each page's own modules). Every refusal names the path and the rule. Three renderers produce the nav, pages and server virtual modules, with frozen page registries that have no prototype.

## Tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | The reserved names, the aliases and the public import modules | `a76f7e1ba` | `extensionContract.js`, `instanceDir.js`, `vite.extensionAliases.ts` (+test), `vite.config.ts`, `vitest.config.ts`, `src/lib/extension/{index,types}.ts`, `src/lib/server/extension/index.ts`, `src/lib/api/adminWriter.ts`, `tsconfig.json` |
| 2 | The scanner and the module renderers | `275b7e039` | `scripts/extension/adminExtension.ts` (+test), `tsconfig.json` |

## Red first

- Task 1: the alias cases, first written into `kit.config.test.ts` (red: `Cannot find module '/extensionContract.js'`, and `config.alias` undefined). After the switch to Vite aliases (see Deviations), the cases moved to `vite.extensionAliases.test.ts`, which was red (`Cannot find module './vite.extensionAliases'`) before the module existed. Green after: 4 tests, plus `kit.config` and `instanceDir` unchanged (24 tests in all).
- Task 2: `adminExtension.test.ts` red (`Cannot find module './adminExtension'`), then 48/48 green. A planted control (registries rendered over `{}` instead of `Object.create(null)`) made 3 registry cases red, and the plant was reverted.

## Assumptions A1 and A2 (settled by hand; nothing committed)

The setup was a scratch overlay at `tests/e2e-runs/scratch-a1/instance/admin/pages/probe/` (gitignored, inside the repository). Its `Page.svelte` imported `{ Button }` from `$extension` and `{ enhance }` from `$app/forms`, and used `$state`. Its `page.server.ts` imported `listCallerProjects` from `$extension-server`. A scratch route, `apps/frontend/src/routes/scratch-a1-probe/{+page.svelte,+page.server.ts}`, imported both by relative path.

- **`vite build`** (`cd apps/frontend && yarn build`): green, with no deprecation warning. The probe was compiled into the client node (`let h=a(0)` and `n(h)`, a runes state source and its update; `enhance` applied as a use action) and into the server entries (`let count = 0`, `typeof listCallerProjects`; the source map points at the overlay's `page.server.ts`). **A1 (build) and A2 hold.**
- **`vite dev`** (`npx vite dev --port 5199`): `GET /scratch-a1-probe` answered 200, and the SSR HTML held `data-probe="a1">probe 0`. **A1 (dev, server side) holds.** However, `GET /@fs/<overlay>/admin/pages/probe/Page.svelte`, the module the client imports (`import Probe from "/@fs/.../Page.svelte"`), answered **403**. SvelteKit sets `server.fs.allow` to its own list (`src`, `src/lib`, `src/routes`, `.svelte-kit`, the `node_modules` directories and the subpath-import directories), not Vite's default of the workspace root. With the overlay's `admin/` added to `server.fs.allow` (a temporary edit of `vite.config.ts`, reverted), the same request answered 200. The module came back compiled with runes (`$.state(0)`, `$.update(count)`), `$extension` resolved to `/src/lib/extension/index.ts` and `$app/forms` to kit's runtime. **Consequence for 271-03: the plugin must add the overlay's `admin/` to `server.fs.allow`, or client hydration of every downstream page fails in `vite dev`, and so in the E2E.**
- **svelte-check** of overlay files is not settled here. The kit-generated `.svelte-kit/tsconfig.json` carries no `paths` for the two names now (Vite aliases, not kit's), so the fixture's tsconfig (271-09) must declare `paths` for `$extension` and `$extension-server`, which is the plan's written fallback.
- The scratch route, the overlay, `apps/frontend/build/` and `.svelte-kit/output/` were removed. The frontend was rebuilt normally (green), and `git status` showed no scratch file.

## Gates

- `cd apps/frontend && yarn vitest run kit.config instanceDir vite.extensionAliases`: 24/24. `yarn vitest run scripts/extension`: 48/48.
- `yarn workspace @openvaa/frontend typecheck`: 0 errors.
- `yarn lint:check`: green after both tasks. Two `eslint --fix` import sorts were needed, the restricted-import rule moved the outcome types to `adminWriter.ts`, and the type import in the scanner test was split out.
- `yarn format:check`: green.
- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`: 27/27 tasks green after each task.
- Acceptance: `grep -n "OPENVAA_INSTANCE_DIR" apps/frontend/instanceDir.js` finds nothing; the file imports `OVERLAY_DIR_VARIABLE`.
- E2E: targeted run skipped, ruling 2026-12-17. Nothing imports the scanner yet. The new `resolve.alias` changes no existing import, because no upstream file imports either name. Projects 271-12's full run must show unchanged: all.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking / written fallback] Vite aliases instead of `kit.config.js` `alias`**
- **Found during:** Task 1.
- **Issue:** SvelteKit 3.4.0 prints `config_option_deprecated_alias` ("will be removed in a future version … Use subpath imports instead") on every `vite dev`, `vite build` and svelte-check run once `alias` is set. Subpath imports (`#…`) resolve only for files whose nearest `package.json` is the frontend's, and a downstream's overlay files are outside it. A contract surface built on an option slated for removal would break downstream on a kit upgrade.
- **Fix:** the plan's written fallback. A new `apps/frontend/vite.extensionAliases.ts` exports `extensionAliases(frontendDir)`, which builds exact-match regex aliases from `PUBLIC_MODULES` and the new `PUBLIC_MODULE_FILES`. `vite.config.ts` uses it in `resolve.alias` and `vitest.config.ts` spreads it into its alias list. `kit.config.js` and `kit.config.test.ts` are unchanged; the alias test lives in `vite.extensionAliases.test.ts`. New files outside `files_modified`: `vite.extensionAliases.ts` and its test. `vite.config.ts` is also outside it (271-03 edits it next).
- **Commit:** `a76f7e1ba`

**2. [Rule 3] Outcome types re-exported through `adminWriter.ts`**
- **Issue:** `no-restricted-imports` refuses `#lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` outside the selectors.
- **Fix:** `apps/frontend/src/lib/api/adminWriter.ts` (outside `files_modified`) re-exports `PendingTasksAcrossOutcome` and `PendingTasksAcrossQuery`, and defines `export type AdminWriter = SupabaseAdminWriter`. `$extension-server` re-exports them from there.
- **Commit:** `a76f7e1ba`

**3. [Rule 2] `tsconfig.json` `files` entries** for `extensionContract.js`, `vite.extensionAliases.ts` (+test) and `scripts/extension/adminExtension.ts` (+test). The frontend tsconfig lists root-level and `scripts/` modules by name, and svelte-check refused `extensionContract.js` until it was listed.
- **Commits:** `a76f7e1ba`, `275b7e039`

**4. Additions within discretion:** `PUBLIC_MODULE_FILES` in `extensionContract.js`. `AdminColumn` and `IconName` on `$extension`. `AdminWriter`, `PendingTasksAcross*` and `AdminActionFailure` on `$extension-server`. Further scanner refusals: `admin/` itself a symbolic link or a file; `pages`/`lib` as files; `nav.json` not a regular file; `Page.svelte` or `page.server.ts` as directories; special files. In the server module, refusals at evaluation of a `load` that is not a function and of `actions` that are not an object, beside the `default` refusal.

### Note on "no other file spells those names as literals"

The code reads every reserved name from `extensionContract.js`. `OPENVAA_INSTANCE_DIR` still appears as **prose** in the TSDoc of `instanceAssets.js`, `scripts/i18n/instanceMessages.ts` and `paraglide.options.ts` (added in 271-01; those files are outside this plan's list), and as a value in `apps/frontend/turbo.json` (JSON cannot import) and in tests. None of these is a code literal a reader resolves.

## Known Stubs

None. `t` on `$extension` is added by 271-05, as planned.

## Hand-over to 271-03

1. **`server.fs.allow`:** add the overlay's `admin/` directory (only when it exists) to `server.fs.allow` in the plugin's `config` hook. SvelteKit's list does not include it, so client imports of overlay modules answer 403 in `vite dev` (measured above). Vite concatenates the array with kit's.
2. **Aliases:** they already live in `vite.config.ts` `resolve.alias` (`extensionAliases`). Register `openvaa:admin-extension` after `settingsTheme(...)` and before `tailwindcss()`, as planned. `vitest.config.ts` already spreads the aliases; add the three virtual-module stubs there.
3. **Virtual modules:** `VIRTUAL_MODULES.{nav,pages,server}` in `extensionContract.js`. `renderNavModule`, `renderPagesModule` and `renderServerModule` take the scan. `renderServerModule`'s checks run when the module is evaluated (in the build's analyse step, or on the first request in dev).
4. **Server-only refusal:** `isServerOnlyOverlayPath(absolutePath, scan.dir)` is ready for the client-environment `resolveId`/`load` refusal. `$extension-server` resolves to `src/lib/server/extension/index.ts`, which is inside the Vite root under `lib/server`, so kit's own server-only check should cover it. Confirm this in the programmatic client build.
5. **`iconNames`:** `scanAdminExtension` takes them as an argument; the route (parsing `ICONS` keys in `src/lib/components/icon/icons.ts`, or the config loader) is 03's to pick.
6. **Scanner errors** name absolute paths. Relativise them in the plugin if repository-relative messages are wanted.
7. **`tsconfig.json` `files`:** list `vite.adminExtension.ts` and its test there, or svelte-check will not see them.
8. **Fixture (271-09):** its tsconfig needs `paths` for `$extension` and `$extension-server` (no kit-generated paths exist for them).

## Self-Check: PASSED

- FOUND: apps/frontend/extensionContract.js, apps/frontend/vite.extensionAliases.ts, apps/frontend/src/lib/extension/index.ts, apps/frontend/src/lib/extension/types.ts, apps/frontend/src/lib/server/extension/index.ts, apps/frontend/scripts/extension/adminExtension.ts
- FOUND: commits a76f7e1ba, 275b7e039
