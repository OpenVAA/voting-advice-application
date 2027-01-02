# Routing

The frontend uses SvelteKit's file-based routing in [`apps/frontend/src/routes`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/src/routes). For the full tree, see the [auto-generated route map](/developers-guide/frontend/routing/generated).

## No locale segment

No route has a locale segment. The locale prefix in a URL, such as `/fi/elections`, is removed by the `reroute` hook in `src/hooks.ts` with Paraglide's `deLocalizeUrl` before SvelteKit matches the route, and the route builder adds it back with the app's `localizeHref` from `#lib/i18n/routing.ts`, which leaves the project's default locale unprefixed. See [Locale resolution](/developers-guide/localization/locale-resolution).

## The route tree

| Directory                                                                | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `(voters)/`                                                              | The Voter App. The `(voters)` group adds no URL segment, so the Voter App's front page is `/`. Its pages are empty: what an address shows is decided and drawn by the [view controller](/developers-guide/frontend/view-controllers).                                                                                                                                                                                                                  |
| `(voters)/(located)/`                                                    | The Voter App pages that need selected elections and constituencies: the questions, the results and the saved candidates. While the selection is missing and cannot be implied, its step is shown in place of the asked page, at the same address.                                                                                                                                                                                                     |
| `contestant/`                                                            | The Contestant App: login, registration, the identity provider's error screen, password reset, help and privacy.                                                                                                                                                                                                                                                                                                                                       |
| `contestant/(protected)/`                                                | The Contestant App pages that need a signed-in session: the app root, and under `[entityType]/[entityId]/` the pages of one entity. See [Entity selection and the entity routes](/developers-guide/contestant-app/entity-selection).                                                                                                                                                                                                                   |
| `admin/`                                                                 | The Admin App's login, start, forgot-password, email-sent and password-reset pages.                                                                                                                                                                                                                                                                                                                                                                    |
| `admin/[[project=uuid]]/(protected)/`                                    | The Admin App pages that need a signed-in session: the dashboard, contestants, pending tasks, questions, branding, support, jobs, question info and argument condensation. The optional `project` segment names the project on the [central host](/developers-guide/configuration/environmental-variables#project-resolution) and is absent in `single` mode, so `/admin/questions` and `/admin/<project id>/questions` are the same page.             |
| `admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/` | The dispatcher of a downstream's Admin App pages, `ROUTE.AdminAppExtension`. It serves each page of the overlay's `admin/pages/`; see [Downstream contract](/developers-guide/configuration/downstream-contract#admin-app-pages).                                                                                                                                                                                                                      |
| `admin/[[project=uuid]]/(protected)/programs/`                           | The programs that may act for the signed-in administrator, `ROUTE.AdminAppPrograms`, off unless `CONNECTED_PROGRAMS` is `true`; see [Connected programs](/developers-guide/admin-app#connected-programs).                                                                                                                                                                                                                                              |
| `api/`                                                                   | Server endpoints: the Admin App's job control, auth, the bank-authentication (OIDC) exchange and its central callback `oidc/central-callback`, the identity provider's registration endpoint, `client-error` (the browser's error reports), `usage` (the usage events the browser sends), `health` (the health check a load balancer reads) and `diagnostics` (what the server resolved for a request, off unless `DEPLOYMENT_DIAGNOSTICS` is `true`). |
| `api/ext/[extEndpoint=extPage]/[...extRest]/`                            | The dispatcher of a downstream's API endpoints. It serves each endpoint of the overlay's `api/`; see [Downstream contract](/developers-guide/configuration/downstream-contract#api-endpoints).                                                                                                                                                                                                                                                         |
| `[x+2e]well-known/oauth-protected-resource/[...resource]/`               | Where a connected program signs in for one of those endpoints, off unless `CONNECTED_PROGRAMS` is `true`; see [Downstream contract](/developers-guide/configuration/downstream-contract#api-endpoints).                                                                                                                                                                                                                                                |

On the central host, a signed-in request to an Admin App path that names no project, such as `/admin/questions?x=1`, is redirected to the same path in the caller's first admin project, `/admin/<project>/questions?x=1`, preferring a project that is not archived. The rest of the path and the search string are kept when they are plain, as `safeRedirectTarget` decides; otherwise the request lands on the project's home. A caller who reaches no project but administers an account, or the deployment, is sent to `/admin/start`, where they create the first one. Such a caller is first redirected (303) from any protected page but the home and the two-step sign-in page to `/admin`, without the search string, and a second factor the session owes is asked for there.

The `(protected)` group is defined once, as `PROTECTED_GROUP` in `#lib/routes/index.ts`. The request hook redirects a user without a session away from any route whose id contains it. See [Request hooks](/developers-guide/frontend/intro#request-hooks).

## `#lib/routes`

[`#lib/routes`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/src/lib/routes) holds everything the app knows about its routes:

- `ROUTE` in `route.ts` maps a route key, such as `Results` or `ContestantAppProfile`, to a SvelteKit route id. `Route` is the type of the keys.
- `isContestantRoute`, `isApiRoute` and `isProtectedRoute` in `route.ts`, and `isAdminRoute` in `appGates.ts`, decide membership from a route id, never from a URL path.
- `APP_GATES` and `resolveAppGate` in `appGates.ts` are the table the request hook uses to gate the Contestant App and the Admin App.
- `hostRoutes.ts` decides which hosts serve a route in `host` mode: `tenant` (the Voter App, the Contestant App and their endpoints), `deployment` (the Admin App, its endpoints and the central bank-authentication callback), `any`, or `hostless` (the health check).
- `params.ts` lists the parameters, `parseParams.ts` reads them from the current page, and `impliedParams.ts` implies elections and constituencies that need not be selected.
- `addressWithoutUnknownIds.ts` removes the election and constituency ids that name nothing from an address, such as an old link's. It shortens a results path that names an unknown election to `/results`. The Voter App's `(voters)/+layout.ts` redirects to the cleaned address when a visitor enters the app, so that the selection starts again. While the project is closed, an address that gives both ids is left as it is.
- `selectionOrder.ts` decides the order of the election and constituency selection: which step an address leads to. The Voter App's two selection pages and the Contestant App's nomination editor ask the same functions with different values; see [Defining nominations](/developers-guide/contestant-app/defining-nominations#the-order-of-the-steps).
- `buildRoute.ts` builds URLs.

`routeConsistency.test.ts` checks `ROUTE` against the route tree in `yarn test:unit`. When you add a route under a `(protected)` directory, also add a `ROUTE` entry for it. When you add a route outside the roots `HOST_ROUTES` in `hostRoutes.ts` lists, such as a new endpoint under `api/`, add an entry there too: in `host` mode a route with no entry answers 404 on every host, and `hostRoutes.test.ts` fails.

## Parameters

A route uses route parameters and search parameters:

- Route parameters are path segments, such as `questionId` in `/questions/[questionId]`, or `electionTab`, `entityTab`, `entity` and `id` in the results route. They are listed in `ROUTE_PARAMS`.
- Search parameters are in the query string. `electionId` and `constituencyId` are `ARRAY_PARAMS`, which accept several values and a single value alike. The Voter App's own addresses do not carry them: the selection is kept in a cookie for the visit. A link may still name them. The selection is then taken from the link, and the address is cleaned.

Parameters hold the ids of rows. The address shows their [short ids](/developers-guide/frontend/short-ids), which `buildRoute` writes and the `reroute` hook turns back.

The results route's `entityTab` and `entity` segments use the param matchers `etPl` and `etSg`, declared in `src/params.ts`, which accept only the plural and singular entity type names.

The dispatcher's `extPage` segment uses the matcher `extPage`, which accepts a downstream page name, and `extRest` holds any further segments, which the page receives as `rest`. The endpoints' dispatcher uses the same matcher for `extEndpoint`. The segment `ext` is reserved for the two dispatchers: upstream adds no other route directory named `ext`, and `yarn assert:downstream-contract` fails when one is present.

## Building routes

Routes are built with [`buildRoute`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/routes/buildRoute.ts). It takes a route key or an options object with the key, the parameter values and an optional `locale`, and optionally the current page. It combines the route's default parameters, the current page's route parameters and the ones you pass, puts each in the path or the query string, and adds the locale prefix with the app's `localizeHref` from `#lib/i18n/routing.ts`, by the project's routing. You never need to tell it which parameters are route parameters and which are search parameters.

In components, use the `getRoute` handle of the [`AppContext`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contexts/app/appContext.type.ts) instead. Its `current` property is a route builder bound to the current page, so the parameters already in effect need not be passed again:

```ts
const appCtx = getAppContext();

// The Results page, with the election the address names
appCtx.getRoute.current('Results');

// A candidate's details in the results
appCtx.getRoute.current({
  route: 'ResultEntity',
  entityTab: 'candidates',
  entity: 'candidate',
  id: candidate.id
});

// The current page in Finnish
appCtx.getRoute.current({ locale: 'fi' });
```

`getRoute` itself is a stable reference that you may destructure; `getRoute.current` is re-derived on every navigation. See [Contexts](/developers-guide/frontend/contexts).

## App routes

See the [auto-generated route map](/developers-guide/frontend/routing/generated).
