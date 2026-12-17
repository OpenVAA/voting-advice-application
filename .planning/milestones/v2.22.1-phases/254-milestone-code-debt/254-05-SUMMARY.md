---
phase: 254-milestone-code-debt
plan: 05
subsystem: frontend build, i18n
tags: [turbo, paraglide, inlang, build-guard, cache-poisoning]
requires: [254-04]
provides:
  - "The cause of the 95-byte Paraglide _index.js in Turbo entry cbbcb3c4e2002df1, confirmed by reproduction: an unreachable CDN leaves the inlang project without plugins and Paraglide compiles zero messages, warns and exits 0"
  - "assertCompiledMessages({ outdir, project }): fails when messages/_index.js exports no message, for both output structures"
  - "paraglide:compile and `vite build` fail on an empty catalogue, so Turbo never caches one"
affects: [254-13]
tech-stack:
  added: []
  patterns: ["a build-only Vite plugin whose buildStart is `order: 'post', sequential: true`, so it runs after another plugin's parallel buildStart has finished"]
key-files:
  created:
    - apps/frontend/scripts/i18n/assertCompiledMessages.ts
    - apps/frontend/scripts/i18n/assertCompiledMessages.test.ts
  modified:
    - apps/frontend/scripts/compile-paraglide.ts
    - apps/frontend/vite.config.ts
    - apps/frontend/tsconfig.json
    - .planning/milestones/v2.22-phases/250-test-speed-measure-then-cut/deferred-items.md
decisions:
  - "The guard checks for an exported message in messages/_index.js, never a file count: the build writes message modules (1208 files), the dev server and compile() locale modules (8)"
  - "The Vite hook is buildStart with order 'post' and sequential true: Paraglide compiles in its own parallel buildStart (enforce 'pre'), and `sequential` makes rolldown wait for it; the offline build failing on a tree whose index was full before the build proves the order"
  - "apps/frontend/turbo.json and the turboBuildInputsGate test are unchanged: the key was right for the tree, the output was wrong, and a failed task is not cached"
  - "Vendoring the inlang plugins is recorded as an option, not done"
requirements-completed: [SC-1]
metrics:
  duration: "~35 min (the targeted E2E run 62 s)"
  completed: 2026-12-14
---

# Phase 254 Plan 05: the Turbo paraglide entry Summary

**Reproduced: with the jsDelivr CDN unreachable and no `project.inlang/cache/`, Paraglide only warns, writes a 95-byte message index byte-identical to the bad Turbo entry's, and exits 0. A new guard, `assertCompiledMessages`, now fails both `paraglide:compile` and `vite build` on an index that exports no message. The test was red first, and the guard was proven against an offline build. The dev server's plugin list is unchanged, and `254-05-cold-entry-dataroot` is green 7/7 with zero deltas.**

## Tasks

| Task | Commit | Proof |
|------|--------|-------|
| 1 Reproduce | `ca5b2d1c3` docs: the cause recorded on the 250 deferred item | See *Reproduction* below. `apps/frontend/project.inlang/cache` (2 paraglide-js + 2 plugin entries) and `settings.json` are unchanged. `src/lib/paraglide/messages/_index.js` was 1729676 bytes, SHA-256 `8c37d90f…b6b7`, before the task and still the same after it. Task 1's verify passed. |
| 2 RED | `7b90f6d24` test: failing test for the guard | `yarn workspace @openvaa/frontend test:unit -- assertCompiledMessages` failed with `Failed to resolve import "./assertCompiledMessages"`: 1 file failed and 457 passed. The `--` filter is not applied through `yarn workspace … test:unit`, so the whole suite ran: 12237 passed, 33 skipped. |
| 2 GREEN | `8b9d06c5f` fix: fail a build or compile that produced no message | 5/5 in the new file. The `scripts/i18n` files pass 37/37, and the whole frontend unit suite passes (458 files, 12242 passed, 33 skipped). Against real outputs, the guard throws on the bad entry's directory and on the offline reproduction, and passes on the sound entry, the online control and today's dev-shape output. |
| 2 Build proofs | (no commit) | With `project.inlang/cache` moved to the scratchpad and the CDN unreachable, `yarn workspace @openvaa/frontend build` exits 1. Its log shows two `PluginImportError` warnings, then `√ [paraglide-js] Compilation complete (message-modules)`, then `error during build: Error: Paraglide compiled no message into …/src/lib/paraglide`, followed by the plugin URLs and the remedy. Under the same conditions `paraglide:compile` exits 1 with the same error. The cache was moved back and the listing is identical. `yarn turbo run build --filter=@openvaa/frontend --force` passes (11/11 tasks, `_index.js` 71763 bytes). After it, `paraglide:compile` exits 0, `check` reports 0 errors and 0 warnings over 3926 files, and `yarn workspace @openvaa/dev-seed test:unit turboBuildInputsGate` passes 14/14. |
| 3 E2E + record | this SUMMARY | See *E2E* and *Dev server plugin list* below. |

## Reproduction (Task 1)

**Cached entries.** These were extracted with Node 24's `zlib.zstdDecompressSync` and a ustar reader.

| Entry | sha | Paraglide files | `messages/_index.js` | `messages.js` |
|-------|-----|-----------------|----------------------|---------------|
| `cbbcb3c4e2002df1` (bad) | `e74373e81` | 9 files (10 manifest paths with the directories) | 95 B: `/* eslint-disable */` + the `LocalizedString` typedef, no export. SHA-256 `d56d9b54…7de7` | 153 B, re-exports `_index.js` |
| `fc61e1779762e41b` (sound) | `19b74a062` | 1215 | 71763 B, 1206 `export * from './<message>.js'` lines | 153 B, the same |

**Setup.** A scratch inlang project held `settings.json` only, with no `cache/` and the `pathPattern`s made absolute to `apps/frontend/messages`. It was compiled with Paraglide 2.25.4's `compile()` and the strategy `['url','cookie','baseLocale']` into a scratch outdir.

- **CDN unreachable.** For that one process, `HTTPS_PROXY`, `https_proxy` and `GLOBAL_AGENT_HTTPS_PROXY` were set to `http://127.0.0.1:1`. The host proxy and `/root/.ccr` were not touched (T-254-12).
  - The compile printed `WARN [paraglide-js] PluginImportError: Couldn't import the plugin "https://cdn.jsdelivr.net/npm/@inlang/plugin-message-format@4/dist/index.js": TypeError: fetch failed`, and the same for `plugin-m-function-matcher@2`.
  - It then resolved, with exit 0.
  - It wrote 9 files, the same set the bad entry holds. `messages/_index.js` is **byte-identical** to the cached one (same SHA-256), and `messages.js` is identical.
  - No `cache/` was created.
- **Control, CDN reachable.** Exit 0, with no warning.
  - It wrote 1208 files under `messages/`. `_index.js` is 71763 B with 1206 exports, byte-identical to the sound entry's.
  - The project's `cache/` was created.

**Cause, confirmed.**
1. A fresh checkout has no `project.inlang/cache/`, which git ignores. If its first compile cannot fetch the plugins from jsDelivr, the inlang SDK loads the project with no message-format plugin.
2. Paraglide compiles zero messages, warns and does not fail.
3. `vite build` succeeds, because `export * as m` of an empty module is not a build error.
4. Turbo caches the result under a key that covers neither the CDN nor the ignored cache, and replays it until `--force`.

## The guard (Task 2)

- `assertCompiledMessages({ outdir, project })` reads `messages/_index.js` and requires one `export` statement that exports a name. Any of these counts: `export * from`, `export { … }` that is not empty, or an exported declaration.
  - A missing index throws. So does one whose only export is `export {}`, or one with no export at all.
  - The error names the outdir and the index path, and lists the project's `modules` URLs from its `settings.json`. It says Paraglide prints a `PluginImportError` warning and compiles an empty catalogue. The remedy it gives is: make the URLs reachable, or restore a populated `project.inlang/cache`, then compile again.
  - It works for both output shapes. It never counts files.
- `scripts/compile-paraglide.ts` calls it after `compile()`.
- `vite.config.ts` adds `openvaa:assert-compiled-messages`, with `apply: 'build'`, right after the Paraglide plugin. Its hook is `buildStart: { order: 'post', sequential: true, handler }`.
  - The reason in one line: Paraglide compiles in its own `buildStart` (`enforce: 'pre'`), which is a parallel hook. `sequential` makes rolldown 1.2.19 (Vite 8.3.8) wait for the earlier plugins' hooks.
  - Order proven: before the offline build, the on-disk index was the full 1.7 MB locale-modules file, yet the build failed. So the guard read Paraglide's fresh empty output.
- `tsconfig.json` lists the two new files, as it already lists `scripts/i18n`'s other files. `check` caught this: `scripts/compile-paraglide.ts` imported a file outside the project.
- `apps/frontend/turbo.json` and `turboBuildInputsGate.test.ts` are unchanged. The key was not wrong for the tree, and a failed task is never cached (T-254-10).

## Dev server plugin list (Task 3)

The config was resolved with `resolveConfig({ root: 'apps/frontend', configFile }, command)`, once at `5387f692c` (the commit before this plan, through a temporary copy of its `vite.config.ts`, since deleted) and once at the tip.

- **serve:** 53 plugins at both commits, **equal**:
  `vite:optimized-deps vite:watch-package-data vite:pre-alias alias openvaa:ignore-unchanged-generated openvaa:settings-theme @tailwindcss/vite:scan @tailwindcss/vite:generate:serve unplugin-paraglide-js vite-plugin-svelte:config vite-plugin-svelte:load-custom vite-plugin-svelte:preprocess vite-plugin-svelte-inspector vite-plugin-sveltekit-resolve-root vite-plugin-sveltekit-guard vite:modulepreload-polyfill vite:bundled-dev-client-imports vite:resolve-dev vite:resolve-builtin:get-environment vite:resolve-builtin vite:html-inline-proxy vite:css builtin:oxc-runtime vite:oxc builtin:vite-json vite:wasm-helper vite:worker vite:asset vite:forward-console vite-plugin-svelte vite-plugin-svelte:setup-optimizer vite-plugin-svelte:load-compiled-css vite-plugin-svelte:compile vite-plugin-sveltekit-setup vite-plugin-sveltekit-remote-guard vite-plugin-sveltekit-remote vite-plugin-sveltekit-env-vars vite-plugin-sveltekit-service-worker vite-plugin-sveltekit-service-worker-env openvaa:restart-on-root-env openvaa:keep-instance-assets-fresh vite:define vite:css-post vite:build-html vite:worker-import-meta-url vite:asset-import-meta-url vite:dynamic-import-vars vite:import-glob vite-plugin-svelte:compile-module vite-plugin-svelte:hot-update vite:client-inject vite:css-analysis vite:import-analysis`
- **build:** 60 plugins before and 61 at the tip. The only difference is `openvaa:assert-compiled-messages` at position 27.

The serve lists are equal, so the change serves no route. The E2E suite is served by the dev server, where the plugin is dropped. The compile script is not used by the dev server, which runs Paraglide through its plugin. So no other project is served, and `--project perm-closed-project` was not needed.

## E2E (D-15, D-16, D-16a)

| Run | Exit | Void | Total | Passed | Failed | Flaky | Skipped | Did not run |
|-----|------|------|-------|--------|--------|-------|---------|-------------|
| `tests/e2e-runs/254-05-cold-entry-dataroot` | 0 | no | 7 | 7 | 0 | 0 | 0 | 0 |

The run took 24.5 s of Playwright time, and the restore was `ok`. The D-16a loop printed VERIFY-OK.

**Deltas against 253-final, plus the zero deltas of 254-01 to 254-04.**

| Project | 253-final | This run | Delta |
|---------|-----------|----------|-------|
| cold-entry-dataroot | 5 | 5 | 0 |
| data-setup-base | 1 | 1 | 0 |
| data-teardown-base | 1 | 1 | 0 |

The test identities (project, file, suite path and title) of these three projects in `results.json` are 7 in each run, with none only in `253-final` and none only in this run, so **no title pins changed**. This plan's delta is 0, and the running expectation stays 1034 tests and 139 projects.

## Option recorded: loading the inlang plugins without the CDN

The guard makes a CDN outage fail loudly (T-254-11, accepted). It does not make the build work offline. Two ways to remove the dependency, neither done here:

- **(a) Vendor the plugins.** Commit the two plugin bundles (for example under `apps/frontend/project.inlang/plugins/`) and point `modules` at them by relative path. The URLs carry only major-version ranges (`@4`, `@2`), so vendoring also pins the exact plugin code, which today can change under an unchanged Turbo key.
- **(b) Install them as devDependencies** and reference them from `node_modules`, if the inlang SDK accepts a local path. That lets the yarn lock and the age gate cover them.

Either way, the Turbo key would cover the plugin code. This is worth a todo for the next milestone. CI's `paraglide:compile` step and every fresh checkout fetch the CDN today.

## Deviations from Plan

**1. [Rule 3 - Blocking] `apps/frontend/tsconfig.json` lists the new files**
- **Found during:** Task 2's `check`.
- **Issue:** `svelte-check` reported that `scripts/i18n/assertCompiledMessages.ts` was not listed in the project. `tsconfig.json` names `scripts/i18n` files one by one.
- **Fix:** Listed `assertCompiledMessages.ts` and its test beside `messageCatalog`'s. `check` now reports 0/0.
- **Commit:** `8b9d06c5f`.

**2. [Plan detail] The guard takes `{ outdir, project }`, not `outdir` alone**
- The error has to name the CDN-loaded plugins, and those are read from the project's `settings.json`. The project can be `./.instance/project.inlang` for a deployment, so the caller passes `PARAGLIDE_OPTIONS.project`.

**3. [Process] The offline build created an empty `project.inlang/cache/`, which was removed before the real cache was moved back**
- The build created the directory through Paraglide's `preparePersistentCacheDirectory`, and it held no fetched plugin.
- After the move back, the listing matches the one recorded before the move.

No Rule 4 decision was needed, and there were no auth gates.

## Known Stubs

None.

## Self-Check: PASSED

- `apps/frontend/scripts/i18n/assertCompiledMessages.ts`, `assertCompiledMessages.test.ts` and this SUMMARY exist.
- Commits `ca5b2d1c3`, `7b90f6d24` and `8b9d06c5f` are in `git log`.
- `tests/e2e-runs/254-05-cold-entry-dataroot` passes the D-16a check. The directory is git-ignored and kept on disk.
