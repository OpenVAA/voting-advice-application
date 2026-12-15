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
resolves_phase: null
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
