import { ADMIN, CONTESTANT, ROUTE, VOTER } from './route';
import { API_ROOT, EXTENSION_API_ROOT } from '../api/base/universalApiRoutes';

/**
 * Which hosts a route is served on when the deployment resolves its project from the request's host.
 *
 * - `tenant`: the routes of one project, the Voter App, the Contestant App, their endpoints and the preview entry. Served on a project's own host, never on a deployment host.
 * - `deployment`: the Admin App, its endpoints, a downstream's own endpoints with the documents that describe them, and the identity provider's central callback. Served on a deployment host, never on a project's own host.
 * - `any`: the routes every host serves: the confirm page of a mailed link, the auth endpoints, client error reports, diagnostics, and SvelteKit's own not-found page.
 * - `hostless`: served on every host with no host lookup and no project. Only the health check is: the load balancer reaches a task by its address, so the request carries that address as its host, which is no deployment host and serves no project.
 *
 * When the project is pinned by configuration, every route is served on every host.
 */
export type RouteHosts = 'tenant' | 'deployment' | 'any' | 'hostless';

/** One entry of the table: a route id, whether the routes below it are covered too, and the hosts they are served on. */
type HostRouteEntry = {
  readonly routeId: string;
  readonly below: boolean;
  readonly servedOn: RouteHosts;
};

/**
 * The hosts a route is served on, matched segment-exact: an entry covers its own route id and, when it covers the routes below it, an id that continues after a `/`.
 * @param routeId - A SvelteKit route id, e.g. `event.route.id`; `null` when no route matched.
 * @returns The hosts, `'any'` for `null` (SvelteKit's own not-found page), or `undefined` for a route id no entry covers.
 */
export function routeHosts(routeId: string | null): RouteHosts | undefined {
  if (routeId === null) return 'any';
  return HOST_ROUTES.find(
    (entry) => routeId === entry.routeId || (entry.below && routeId.startsWith(`${entry.routeId}/`))
  )?.servedOn;
}

/** The route id of the documents that name the service whose tokens an endpoint accepts. SvelteKit writes a leading dot of a segment as `[x+2e]`. */
const RESOURCE_METADATA_ROOT = '/[x+2e]well-known/oauth-protected-resource';

/** The table. A new route root is served on no host until it is listed here. */
const HOST_ROUTES: ReadonlyArray<HostRouteEntry> = Object.freeze([
  { routeId: VOTER, below: true, servedOn: 'tenant' },
  { routeId: CONTESTANT, below: true, servedOn: 'tenant' },
  { routeId: `${API_ROOT}/contestant`, below: true, servedOn: 'tenant' },
  // Before the `/api/oidc` entry, which would otherwise match it: the first matching entry wins.
  { routeId: ROUTE.ContestantAppIdentityProviderCentralCallback, below: false, servedOn: 'deployment' },
  { routeId: `${API_ROOT}/oidc`, below: true, servedOn: 'tenant' },
  { routeId: `${API_ROOT}/usage`, below: false, servedOn: 'tenant' },
  { routeId: `${API_ROOT}/voter-session`, below: false, servedOn: 'tenant' },
  { routeId: ROUTE.AppPreview, below: true, servedOn: 'tenant' },
  { routeId: ADMIN, below: true, servedOn: 'deployment' },
  { routeId: `${API_ROOT}/admin`, below: true, servedOn: 'deployment' },
  { routeId: EXTENSION_API_ROOT, below: true, servedOn: 'deployment' },
  { routeId: RESOURCE_METADATA_ROOT, below: true, servedOn: 'deployment' },
  { routeId: ROUTE.AuthConfirm, below: false, servedOn: 'any' },
  { routeId: `${API_ROOT}/auth`, below: true, servedOn: 'any' },
  { routeId: `${API_ROOT}/client-error`, below: false, servedOn: 'any' },
  { routeId: `${API_ROOT}/diagnostics`, below: false, servedOn: 'any' },
  { routeId: `${API_ROOT}/health`, below: false, servedOn: 'hostless' }
] as const);
