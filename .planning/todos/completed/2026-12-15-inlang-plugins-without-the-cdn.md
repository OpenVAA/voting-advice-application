---
created: 2026-12-15
title: "Load the inlang plugins without the jsDelivr CDN, so the Paraglide compile works offline and Turbo's key covers the plugin code"
area: frontend / build tooling
severity: minor
source: "Phase 254 plan 05 (the option it recorded after reproducing the empty-catalogue Turbo entry); filed by plan 13"
files:
  - apps/frontend/project.inlang/settings.json
  - apps/frontend/scripts/i18n/assertCompiledMessages.ts
  - apps/frontend/turbo.json
resolves_phase: 256
tags: [frontend, tooling, i18n, build, improvement]
keywords: [paraglide, inlang, plugins, jsdelivr, cdn, turbo-cache, offline-build]
triage:
  date: 2026-12-15
  package: "frontend"
  app: "none"
  type: "ci-tooling"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Operator ruled 2026-12-15: (a) vendor the two bundles (revised from (b) after the install footprint was measured)"
---

## Where this comes from

Phase 254 plan 05 reproduced the cause of a stale Turbo entry that held an empty message catalogue: `apps/frontend/project.inlang/settings.json` loads `@inlang/plugin-message-format@4` and `@inlang/plugin-m-function-matcher@2` from jsDelivr, and the module cache `project.inlang/cache/` is ignored by git. When the CDN cannot be reached, Paraglide only warns and writes an empty catalogue. The plan added `assertCompiledMessages`, which fails the build and `paraglide:compile` on a catalogue with no message, so such a build is no longer cached. The build still needs the CDN, and the plugin code can change under an unchanged Turbo key, since the URLs carry only major-version ranges. See `.planning/milestones/v2.22.1-phases/254-milestone-code-debt/254-05-SUMMARY.md` § Option recorded.

## Options

- **(a) Vendor the plugins.** Commit the two bundles (for example under `apps/frontend/project.inlang/plugins/`) and point `modules` at them by relative path. This pins the exact plugin code.
- **(b) Install them as devDependencies** and reference them from `node_modules`, if the inlang SDK accepts a local path. The yarn lock and the dependency-age gate then cover them.

Either way Turbo's key covers the plugin code, and CI's `paraglide:compile` step and a fresh checkout no longer fetch the CDN.

## Operator ruling (2026-12-15)

**(b) Install the plugins as devDependencies.** Add `@inlang/plugin-message-format` and
`@inlang/plugin-m-function-matcher` to `apps/frontend/package.json` at versions that pass the dependency-age
gate, and point `modules` at their built entry in `node_modules`. First check that the inlang SDK resolves a
local path (relative to `project.inlang/`) in `compile()` and in the Vite plugin; if it does not, fall back to
(a), vendoring the bundles, and record why. Done when a compile with the CDN unreachable produces the full
catalogue, `yarn install` and `yarn dedupe --check` are clean, and `turboBuildInputsGate` still passes.

## Operator ruling, revised (2026-12-15)

Shown that installing the plugin packages adds about 100 MB to every install (their declared dependencies
`@inlang/sdk`, `@lix-js/sdk`, `binaryen` and more, none of which the build loads), the operator switched to
**(a) vendoring**: commit the two built bundles under `apps/frontend/project.inlang/plugins/` with their source
URL, version and SHA-256 recorded, and point `modules` at them. Phase 256 plan 01, CONTEXT D-01c.

## Resolution (phase 256, 2026-12-15)

Done by plan 256-01 under the operator's ruling D-01c (vendor the plugins), with the placement of D-18.

- **Placement.** The bundles live beside `project.inlang/`, in the tracked directory `apps/frontend/i18n-plugins/` (`plugin-message-format.js`, `plugin-m-function-matcher.js`), and `project.inlang/settings.json` lists `./i18n-plugins/plugin-message-format.js` and `./i18n-plugins/plugin-m-function-matcher.js`. The SDK resolves a local entry against the parent of the `.inlang` folder (D-01a), so the paths are relative to `apps/frontend/`. A scratch compile proved the layout before any repo change: offline, no `PluginImportError`, 1206 exports, both files byte-unchanged; the SDK wrote only its own `.gitignore`, `.meta.json`, `README.md` and `.lix/README.md` into the scratch `project.inlang/` and nothing into `i18n-plugins/`. The `project.inlang/plugins/` fallback was not needed.
- **Provenance.** `apps/frontend/i18n-plugins/PROVENANCE.json` records, per bundle, the jsDelivr URL at the exact version, the npm tarball URL, `path_in_tarball`, the version, the byte count and the full SHA-256: `@inlang/plugin-message-format` 4.6.4, 170,540 B, `e075989468c5ce0820ac0030044a645a3c979987348b1657b8af6d716b6ad704`; `@inlang/plugin-m-function-matcher` 2.4.6, 846,090 B, `0c15be7f8f267e645bc82d2f81cd0371efabd2908cb5a04140da6345f06a2d65`. Both were fetched from jsDelivr at the exact versions and hash-equal to the checkout's cached copies (`verified_against: jsdelivr`). `scripts/i18n/inlangModules.test.ts` fails when a `modules` entry is a URL, missing, untracked, or differs in size or hash from the record.
- **No dependency.** No `package.json` and no `yarn.lock` changed (`git diff --quiet ceaa24c27 -- yarn.lock package.json apps/frontend/package.json`).
- **Offline proof with its control.** With `HTTPS_PROXY`/`HTTP_PROXY` (both cases) and `GLOBAL_AGENT_HTTPS_PROXY` set to `http://127.0.0.1:1` for the one process and `project.inlang/cache` moved away, a `fetch` of the jsDelivr URL failed and the old URL settings compiled to the 95-byte empty index (`d56d9b54…`). Under the same environment the new settings: `paraglide:compile` and `vite build` exit 0 with no `PluginImportError` and no `fetch failed`, and the output trees are byte-identical to the online compile of the old settings for both output structures (`message-modules` 1215 files, `locale-modules` 15 files) and to the build's own Paraglide output. The generated instance project (`../i18n-plugins/…`) compiles offline to the full catalogue with the override applied.
- **Turbo.** Both bundles and `PROVENANCE.json` are keys of the `@openvaa/frontend#build` dry-run `inputs`; `turboBuildInputsGate` asserts that each `modules` entry is a local `./i18n-plugins/` file and is hashed.
- **Tools.** ESLint `ignores`, `.prettierignore`, and the `VENDORED_EXCLUSIONS` of the comment-hygiene guard and the planning-reference report (operator ruling D-23) leave the bundles alone.
- **Run.** `tests/e2e-runs/256-01-voter-locale-prefix`: wrapper exit 0, 5/5 (`data-setup-base` 1, `voter-locale-prefix` 3, `data-teardown-base` 1), counts and titles equal to `255-final`; the dev server compiled from the vendored bundles with no `PluginImportError`.
- **Left open.** An instance message that overrides a frontend key makes the instance compile take minutes; pre-existing, logged in the phase's `deferred-items.md`.
- **Full run.** `tests/e2e-runs/256-final` (plan 256-05, no `--project`, head `cf5ea00d1`): 1034/1034 in 139 projects, identities equal to `255-final`'s, in 55.2 min.
