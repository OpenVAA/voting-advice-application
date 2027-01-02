# Routes

> See also the online doc [Routing](https://openvaa.org/developers-guide/frontend/routing) (or [locally](</apps/docs/src/routes/(content)/developers-guide/frontend/routing/+page.md>))

This directory contains the SvelteKit route structure for the OpenVAA frontend application.

Locale handling is managed by Paraglide JS via the reroute hook in `src/hooks.ts`. Locale prefixes are added/stripped transparently.

- Voters app routes are in `(voters)/`, with those requiring a selected election and constituency under `(voters)/(located)/`. Their pages are empty: they are the grammar of the address, and `#lib/voterFlow` decides and draws the view
- Contestant app routes are in `contestant/`, and the ones requiring a signed-in user under `contestant/(protected)/`, where the pages of one entity are under `contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/`
- Admin app routes are in `admin/`, and the ones open only to a user with an admin grant that reaches the project (`ADMIN_GRANTS`) under `admin/[[project=uuid]]/(protected)/`, whose optional `project` segment names the project on the central host and is absent in `single` mode
- Server endpoints are in `api/` — `api/admin/[[project=uuid]]/commands/[command]` (every change an Admin App page makes) and `api/admin/[[project=uuid]]/jobs/**` (the state of the jobs), each open only to a verified user with an admin grant that reaches the project, `api/auth/**`, `api/oidc/**` (the identity provider's authorize endpoint, its callback, which registers or finds the account, and the central callback, which in `host` mode sends the provider's answer on to the project's own host), `api/contestant/identity-provider` (the save, resend and acknowledge of the identity provider's gate), plus `api/health`, `api/diagnostics` and `api/usage`

## Loads and pages decide nothing by themselves

What a user of the Voter App or the Contestant App is shown is decided by the app's view controller, `#lib/voterFlow` or `#lib/contestantFlow`. A load asks it through `follow.ts` there and calls no `redirect` of its own, and a page moves the user through a Command or the controller, not with `goto`. `#lib/_guards/view-controllers-guard.test.ts` holds this. See [View controllers](https://openvaa.org/developers-guide/frontend/view-controllers) (or [locally](</apps/docs/src/routes/(content)/developers-guide/frontend/view-controllers/+page.md>)).

Route params hold the ids of rows; the address shows their short ids, which `buildRoute` writes and the reroute hook in `src/hooks.ts` turns back.

The only non-route file directly in this directory is `+error.svelte`. The app
shell components live outside the router's namespace, at
`#lib/layouts/main/`, behind the `#layouts` alias and a two-level barrel: `Layout.svelte`
(skip link, `<main>` landmark, drawer and menu), `Header.svelte`, `MainContent.svelte` /
`SingleCardContent.svelte` (the `<h1>` and the `[data-focus-on-nav]` post-navigation focus
target), `Banner.svelte` and `MaintenancePage.svelte`. Import them as
`import { MainContent } from '#layouts/main/index.ts';` — the alias resolves identically from any
depth, and `#lib/layouts/tests/noRelativeLayoutImports.test.ts` fails the unit suite if a
relative path to one of them reappears. The post-login redirect-target validator that the two
login form actions share also lives outside this directory, at
`#lib/routes/loginRedirectTarget.ts`, alongside the route definitions.

## The `(protected)` groups are guarded against drift

The group segment is defined once, as `PROTECTED_GROUP` in `#lib/routes/route.ts`, and the two
group-prefix constants and both membership predicates are built from it. `#lib/routes/routeConsistency.test.ts`
runs in `yarn test:unit` and holds three things to that one definition: the pattern, this directory
tree, and the application session-gate handler (`appGateHandle`) in `src/hooks.server.ts`.

So, when you add a route under a `(protected)` directory, also add a `ROUTE` entry addressing it, or
the unit suite goes red naming the directory. When you remove one, remove its `ROUTE` entry too. And
decide route membership from `event.route.id` through `isContestantRoute` / `isProtectedRoute`, never
from a substring or suffix test on `url.pathname` — a pathname carries the deployment's base path,
the locale prefix and resolved parameter values, so a substring test misfires under a path prefix
containing the word. Testing a served URL prefix with `startsWith`, as the handler's API skip does,
stays allowed.

See the Routing documentation for detailed information.
