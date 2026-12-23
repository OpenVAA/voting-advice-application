---
phase: 275-admin-flows-across-hosts
plan: 04
requirements: [RES-07]
completed: 2026-12-23
---

# Phase 275 Plan 04: Links and redirects across hosts Summary

Commits: `36abea2994`, `517404aca3`

`lib/server/project/appOrigins.ts` builds the other app's address. In single mode it answers no other host, so every address there is the path it was. In host mode the contestant page's two links lead to the project's primary host (disabled with a visible reason when there is none), and Exit, the redirects out of the Contestant App and the confirm page's Cancel lead to the central host with the project named in the path. The Contestant App's password sign-in admits Admin App grants in host mode only. While the Contestant App is closed, its two sign-in pages render in host mode only, when `redirectTo` names a contestant's page.

`$extension-server` exports `setProjectLocalesAndRefresh` (W1).

Deviation: `ActAsState.adminApp` is absent in single mode, where the plan had an empty `adminOrigin`. The disabled state of the two links has a component test; no axe scan covers it.

Runs: `275-green` 11/11, `275-single-contestants` 50/50, `275-single-recovery` 8/8. Frontend unit 16407 passed, functions 2213 passed; `lint:check` and `build` green.
