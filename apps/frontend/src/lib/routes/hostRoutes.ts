import { ADMIN, CONTESTANT, ROUTE, VOTER } from './route';
import { API_ROOT } from '../api/base/universalApiRoutes';

/**
 * Which hosts a route is served on when the deployment resolves its project from the request's host.
 *
 * - `tenant`: the routes of one project, the Voter App, the Contestant App and their endpoints. Served on a project's own host, never on a deployment host.
 * - `central`: the Admin App and its endpoints. Served on a deployment host, never on a project's own host.
 * - `any`: the routes every host serves: the confirm page of a mailed link, the auth endpoints, client error reports, diagnostics, and SvelteKit's own not-found page.
 * - `hostless`: served on every host with no host lookup and no project. Only the health check is: the load balancer reaches a task by its address, so the request carries that address as its host, which is no deployment host and serves no project.
 *
 * When the project is pinned by configuration, every class is served.
 */
export type HostRouteClass = 'tenant' | 'central' | 'any' | 'hostless';

/** One entry of the table: a route id, whether the routes below it are covered too, and their class. */
type HostRouteEntry = {
  readonly routeId: string;
  readonly below: boolean;
  readonly hostClass: HostRouteClass;
};

/** The table. A route id no entry covers has no class, so a new route root is served on no host until it is listed here. */
const HOST_ROUTES: ReadonlyArray<HostRouteEntry> = Object.freeze([
  { routeId: VOTER, below: true, hostClass: 'tenant' },
  { routeId: CONTESTANT, below: true, hostClass: 'tenant' },
  { routeId: `${API_ROOT}/contestant`, below: true, hostClass: 'tenant' },
  // Before the `/api/oidc` entry, which would otherwise match it: the first matching entry wins.
  { routeId: ROUTE.ContestantAppIdentityProviderCentralCallback, below: false, hostClass: 'central' },
  { routeId: `${API_ROOT}/oidc`, below: true, hostClass: 'tenant' },
  { routeId: `${API_ROOT}/usage`, below: false, hostClass: 'tenant' },
  { routeId: ADMIN, below: true, hostClass: 'central' },
  { routeId: `${API_ROOT}/admin`, below: true, hostClass: 'central' },
  { routeId: '/auth/confirm', below: false, hostClass: 'any' },
  { routeId: `${API_ROOT}/auth`, below: true, hostClass: 'any' },
  { routeId: `${API_ROOT}/client-error`, below: false, hostClass: 'any' },
  { routeId: `${API_ROOT}/diagnostics`, below: false, hostClass: 'any' },
  { routeId: `${API_ROOT}/health`, below: false, hostClass: 'hostless' }
] as const);

/**
 * The host class of a route, matched segment-exact: an entry covers its own route id and, when it covers the routes below it, an id that continues after a `/`.
 * @param routeId - A SvelteKit route id, e.g. `event.route.id`; `null` when no route matched.
 * @returns The class, `'any'` for `null` (SvelteKit's own not-found page), or `undefined` for a route id no entry covers.
 */
export function routeHostClass(routeId: string | null): HostRouteClass | undefined {
  if (routeId === null) return 'any';
  return HOST_ROUTES.find(
    (entry) => routeId === entry.routeId || (entry.below && routeId.startsWith(`${entry.routeId}/`))
  )?.hostClass;
}
