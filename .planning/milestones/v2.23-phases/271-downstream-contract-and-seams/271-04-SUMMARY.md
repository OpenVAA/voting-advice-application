---
phase: 271-downstream-contract-and-seams
plan: 04
subsystem: admin-app
tags: [downstream, admin-extension, dispatcher, navigation, project-selection, wr-03]
requires:
  - apps/frontend/vite.adminExtension.ts and the three virtual modules (271-03)
  - apps/frontend/extensionContract.js (271-02)
provides:
  - "/admin/[<project>/]ext/[extPage=extPage]/[...extRest] (ROUTE.AdminAppExtension): admitted loads, gated actions"
  - the extPage matcher (src/lib/routes/matchers/extPage.ts)
  - projectChoices on the protected layout's admitted answer (only with a selection registered); params.project tracked
  - AdminNav's downstream entries and project-selection slot
affects: [271-05, 271-07, 271-08, 271-09, 271-10, 271-12]
tech-stack:
  added: []
  patterns:
    - "registry lookups with Object.hasOwn over null-prototype objects, in the load, the actions and the page"
    - "actions object built at module load from the registry's actionNames, each wrapped in requireAdminAction"
key-files:
  created:
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/+page.server.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/+page.svelte
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/page.server.test.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/page.svelte.test.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/__tests__/PagePropsProbe.svelte
    - apps/frontend/src/lib/routes/matchers/extPage.ts
    - apps/frontend/src/lib/routes/matchers/extPage.test.ts
    - apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte.test.ts
    - apps/frontend/src/lib/dynamic-components/navigation/admin/__tests__/ProjectSelectionProbe.svelte
    - apps/frontend/src/lib/dynamic-components/navigation/admin/__tests__/LanguageSelectionStub.svelte
  modified:
    - apps/frontend/src/lib/routes/route.ts
    - apps/frontend/src/lib/routes/params.ts
    - apps/frontend/src/lib/routes/route.test.ts
    - apps/frontend/src/params.ts
    - apps/frontend/src/lib/analytics/pageviewRoutes.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/+layout.server.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/layout.server.test.ts
    - apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte
decisions:
  - "DEFAULT_PARAMS gives AdminAppExtension extRest: '', so buildRoute({ route: 'AdminAppExtension', extPage }) resolves; AdminNav passes extRest: '' explicitly as well, because buildRoute carries every current route param and would otherwise copy the current page's rest of path into each entry's href"
  - "The project selection is drawn in its own div above the signed-in NavGroup, not inside it: NavGroup's children sit in a role=list container, where a non-listitem child is an axe violation"
  - "hrefFor decides host vs single on the client from page.params.project (the URL names the project only on the central host); the server's projectResolution is not exposed to the client"
  - "projectChoices: every served project only when projectResolution().mode is 'host'; any other mode (single, or an unusable configuration that cannot start) offers the request's project alone (fails closed)"
  - "An unknown page answers error(404, t('error.404')), as the other Admin pages do; the admin-literals guard refuses a literal message"
  - "An action the current page lacks answers fail(404, { type: 'error', error: 'Not found' }), the admin actions' refusal shape"
metrics:
  completed: 2026-12-18
  tasks: 2
  files: 18
---

# Phase 271 Plan 04: The dispatcher, navigation entries and project selection Summary

**Status: Pending operator review.**

One upstream route, `/admin/[<project>/]ext/<page>[/<rest>]`, now serves every page a downstream registers. Its load waits for the protected layout's admission and calls no downstream code for a caller the layout did not admit. Every action runs the admin gate before the page's action and before the form is read. Pages and actions are looked up with `Object.hasOwn` on registries that have no prototype, so an unknown name, or a name such as `constructor`, answers 404. `AdminNav` draws a downstream's entries after upstream's items and a registered project selection at the top of the signed-in group, and it imports only the navigation module. The protected server load now tracks `params.project` (265's WR-03). When a selection is registered, it also answers `projectChoices`. With an empty registry the route answers 404 for every page and the Admin App is otherwise unchanged.

## Tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | The dispatcher, the route constant and the matcher | `bb94eaa52` | dispatcher `+page.server.ts`, `+page.svelte`, their tests and probe; `extPage.ts` (+test); `route.ts`, `params.ts`, `route.test.ts`; `src/params.ts`; `pageviewRoutes.ts` |
| 2 | Navigation entries, project selection, the tracked project | `a82db958e` | protected `+layout.server.ts` (+test); `AdminNav.svelte` (+test, two stubs) |

## Red first

- **`extPage.test.ts`:** written together with the matcher. Red was then confirmed by moving the matcher away (`Cannot find module './extPage'`) and restoring it: 16/16 green.
- **Dispatcher:** `page.server.test.ts` and `page.svelte.test.ts` were red (`Cannot find module …/+page.server`, `Failed to resolve import "./+page.svelte"`), then 23/23 green.
- **`route.test.ts`:** 4 new `AdminAppExtension` cases were red (single path, host path keeping the project and dropping the current rest, rest built, route id), then green. `routeConsistency.test.ts` and `pageviewRoutes.test.ts` walk the tree and pass with the new route and entry, with no edit.
- **`layout.server.test.ts`:** 6 new cases were red (the param read first, the param read on refused and projectless paths, host and single choices, null and one log line for a failed or throwing read), then 28/28 green. Existing case 7 had to change: `params` used to throw on any read and now answers `project` alone, recording each read. `url`, `route` and any other param still throw.
- **`AdminNav.svelte.test.ts`:** 5 cases were red (the entries, the project kept, the selection in host and single forms, the import assertion). The upstream-only case passed before and after, as it must. Then 9/9 green.

## Planted controls (Task 1; each seen red, then reverted by restoring a byte copy)

| Plant | Result |
|---|---|
| The load without the `admitted` check | 1 red: "waits for the protected layout and, for a caller it does not admit, …" |
| The load without the wait (`const admitted = true` instead of `await event.parent()`) | 1 red: the same case |
| An action without the gate | 3 red: the 401 and 403 refusals (the page action ran and the form was read) and the gate-before-action order |
| Plain indexing instead of `Object.hasOwn` (page and action lookups) | 1 red: "answers 404 for an action the current page has only through its prototype" (`Object.prototype.constructor` was called). The page lookup does not go red with plain indexing, because the registry has no prototype; `hasOwn` there is defence in depth |

## A6 (settled)

SvelteKit accepts a `+page.server.ts` whose `actions` object is built from the registry when the module loads. The unit test evaluates the module: `actions` keys equal `actionNames`. The real build was also checked by hand, with nothing committed. A scratch overlay, `tests/e2e-runs/scratch-a6/instance/admin/pages/probe/`, had a `Page.svelte` importing a type from `$extension` and a `page.server.ts` exporting `load` and `actions = { ping }`. `OPENVAA_INSTANCE_DIR=… yarn workspace @openvaa/frontend build` was green, so kit's analyse step accepted the route. The action's marker string appeared only in `.svelte-kit/output/server/chunks/admin-extension-server.js`, not in client output, and the page was compiled into a client node of its own (`nodes/37.*.js`). The scratch overlay was removed and the plain build rerun green.

## Gates

- `cd apps/frontend && yarn vitest run "src/routes/admin/" -t dispatcher`: 23/23. `src/lib/routes src/lib/analytics`: 948/948 after Task 1. `src/lib/dynamic-components/navigation`: 61/61. The protected-layout cases: 28/28.
- `yarn workspace @openvaa/frontend typecheck`: 0 errors (4876 files).
- `yarn lint:check`: green, including `assert:admin-literals`. Its first run on Task 1 found the literal `error(404, 'Not found')`, which was fixed to `t('error.404')` before the push.
- `yarn format:check`: green.
- `yarn workspace @openvaa/frontend build` (plain): green. The layout imports the server virtual module and `AdminNav` the nav module.
- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`: 27/27 tasks green.
- Acceptance: `grep -c requireAdminAction` on the dispatcher's `+page.server.ts` gives 2. `grep -c Object.hasOwn` gives 2 in `+page.server.ts` and 1 in `+page.svelte`.
- E2E: targeted runs skipped, ruling 2026-12-17. No page is registered outside the fixture, and 271-10 proves the route live.

## E2E projects 271-12's full run must show unchanged

The protected layout's server load (now param-tracked, with an extra import) and `AdminNav` serve every Admin page. `ROUTE`, `ROUTE_PARAMS`, `src/params.ts` and `PAGEVIEW_ROUTES` changed.

- Every `admin-*` project: `admin-access`, `admin-account-flows`, `admin-contestants`, `admin-nomination-review`, `admin-questions`, `admin-a11y-scan` (the nav markup is unchanged with no registry, and axe runs over it).
- The `perm-*` projects that open the Admin App: `perm-closed-project`, `perm-question-drafts`, `perm-locale-subset`.
- `support-tickets` and `support-notify` (Admin support pages), and `invitation-landing`, `contestant-entity-selection` and `contestant-entry-phone`. Their specs drive `/admin` URLs, the Contestant/Admin hand-offs.
- `voter-prefs-tracking` (`analytics-privacy.spec.ts` checks Admin pageviews) and, at the close, `analytics-consent-free` (`271-full-consent-free`), because `PAGEVIEW_ROUTES` gained an entry.
- `edge-host-mode` is not run, as before. Note that host-mode client-side project switching now reruns the protected load (WR-03), and no default-suite spec switches projects client-side.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1] Literal 404 message.** The first Task 1 version had `error(404, 'Not found')`, which `assert:admin-literals` refuses (`error-message`). It became `error(404, t('error.404'))`, as in the other Admin pages. The fix was folded into the Task 1 commit before any push.

**2. [Rule 1] The current page's rest of path in nav hrefs.** `buildRoute` copies every current route param, so on `/admin/ext/people/a/b` an entry for `overview` would have pointed at `/admin/ext/overview/a/b`. `AdminNav` passes `extRest: ''`, and a test pins it. `DEFAULT_PARAMS.AdminAppExtension = { extRest: '' }` lets a plain `buildRoute({ route: 'AdminAppExtension', extPage })` resolve the rest parameter.

**3. [Rule 2 - a11y] Selection placement.** The selection is drawn in its own `div` (`px-16 pt-md`) directly above the signed-in `NavGroup`. Inside the group it would sit in a `role="list"` container as a non-listitem, which axe refuses. It is still the first thing in the signed-in part of the menu, after the close button, and a test pins that order.

**4. Test harness files outside `files_modified`:** `ext/…/__tests__/PagePropsProbe.svelte`, `navigation/admin/__tests__/ProjectSelectionProbe.svelte` and `LanguageSelectionStub.svelte`, following the tree's `__tests__/*Harness.svelte` convention. `pageviewRoutes.test.ts` needed no edit.

**5. Discretion:**
- `hrefFor` reads the mode from `page.params.project`.
- `projectChoices` treats only `mode === 'host'` as "every project".
- The choices read logs one line on a failed outcome and one line, with the error, on a throw. `readUserProjects` logs its own failure code underneath, so a real failure produces two lines in total (the layout's and the reader's). The test counts the layout's.
- `AdminNav`'s `label()` casts an `ext.` key to `TranslationKey`, with a `// reason:` line (see hand-over 1).

## Out of scope, noticed

- `apps/frontend/vitest.config.ts`'s `NODE_TEST_GLOBS` still names `src/routes/admin/\(protected\)/contestants/**` and `…/pending-tasks/**`, paths from before the `[[project=uuid]]` segment. Those tests therefore run in jsdom, or in node through their own docblock. This is harmless and not this plan's to fix.

## Known Stubs

None. The registries are the plugin's (empty without an overlay). The test probes are test-only.

## Hand-over to 271-05

1. **`t` widening:** `AdminNav.svelte`'s `label(key)` casts an `ext.` key with `// reason: an ext. key is not a TranslationKey; …`. When 05 widens `t` (`TranslationKey | ExtensionMessageKey`, the same runtime function), replace `label(entry.label)` with `t(entry.label)` and delete the helper and its reason line.
2. **Nav label presence:** D-07 asks that a nav label be an `ext.` key present in the overlay's messages. 271-02's scanner checks only the `ext.` prefix, so the presence check against the overlay's `ext.` namespaces is 05's to add, where those namespaces are parsed.
3. The test pattern for a component reading a downstream registry is `vi.mock('virtual:openvaa/admin-extension-nav', () => ({ get nav() {…}, get ProjectSelection() {…} }))`, with getters so that each case can set its own registry.

## Hand-over to later plans

- **271-07 (IN-03):** `listCallerProjects` has a second caller, `projectChoicesFor` in the protected `+layout.server.ts`, which passes `{ fetch, locals }`. Narrow it there too. Its test mocks `#lib/api/adminWriter.ts`'s `listCallerProjects`.
- **271-08 (contract):** an unknown page answers `error(404, t('error.404'))`. An unknown or prototype-only action answers `fail(404, { type: 'error', error: 'Not found' })`, and a gate refusal answers 401/403 in the same shape. `hrefFor` answers `/admin/<id>` when the URL names the project and `/admin` otherwise. The selection is drawn in a `div` above the first nav group. Adding or removing a page or editing `nav.json` needs a dev-server restart (271-03 hand-over 3).
- **271-09/10 (fixture, E2E):** nav entries are `a[data-testid="nav-menu-item"]` with the label as text. The selection component's links must carry `data-sveltekit-reload` (the fixture's job). The dispatcher passes `data` (`{}` when the load answers nothing), `form` (`null` when absent) and `rest` (a string array).

## Self-Check: PASSED

- FOUND: the dispatcher's `+page.server.ts`, `+page.svelte` and both tests; `src/lib/routes/matchers/extPage.ts` (+test); `AdminNav.svelte.test.ts`; the three `__tests__` components
- FOUND: commits bb94eaa52, a82db958e
