/**
 * The per-request decision of which project, if any, a request is served for, and whether its host serves its route.
 *
 * The handle runs before any session or project work, so a request to a host that serves nothing costs no cookie parse, no auth refresh and no data read. A refusal is a bare response with no body: rendering an error page would build the data adapters for a request that has no project.
 *
 * The host is the request URL's host, which the Node adapter has already taken from `HOST_HEADER` or `Host`; no forwarded header is read here.
 */

import { routeHostClass } from '#lib/routes/index.ts';
import { normaliseHost } from './hostName';
import { hostProjects } from './hostProjectMemo';
import { projectResolution } from './resolution';
import type { Handle } from '@sveltejs/kit/hooks';
import type { HostRouteClass } from '#lib/routes/index.ts';
import type { HostProjectAnswer } from './hostProjectMemo';
import type { ProjectResolutionConfig, ProjectResolutionUnusable } from './resolution';

/**
 * How a request's host was classified.
 *
 * - `single`: the project is pinned by configuration.
 * - `tenant`: the host serves one project.
 * - `deployment`: the host is one of the deployment's own and serves no project.
 * - `unresolved`: the host was not looked up, because the route is served on every host with no project.
 */
export type HostClass = 'single' | 'tenant' | 'deployment' | 'unresolved';

/** The dependencies of {@link createProjectResolutionHandle}. */
export type ProjectResolutionHandleDeps = {
  /** The deployment's project-resolution configuration, read on every request. */
  config: () => ProjectResolutionConfig | ProjectResolutionUnusable;
  /** The project a host serves, `null` for none, `'unavailable'` when it could not be read. Never rejects. */
  hostProject: (host: string) => Promise<HostProjectAnswer>;
  /** The host class of a route id. */
  routeHostClass: (routeId: string | null) => HostRouteClass | undefined;
};

/**
 * Create the handle that puts the request's project and host class on `event.locals`, or refuses the request.
 *
 * In `single` mode every route is served with the pinned project. In `host` mode the health check is served on every host with no lookup; a deployment host serves `central` and `any` routes with no project; a host that serves a project serves its `tenant` and `any` routes; anything else answers 404, and a host whose project could not be read answers 503. An unusable configuration fails every request but the health check with its message.
 * @param deps - The configuration, the host lookup and the route table.
 * @returns The handle.
 */
export function createProjectResolutionHandle({
  config,
  hostProject,
  routeHostClass
}: ProjectResolutionHandleDeps): Handle {
  return async ({ event, resolve }) => {
    const resolution = config();

    if (resolution.mode === 'single') {
      event.locals.projectId = resolution.pinnedProjectId;
      event.locals.hostClass = 'single';
      return resolve(event);
    }

    const routeClass = routeHostClass(event.route.id);
    if (routeClass === 'hostless') {
      event.locals.projectId = undefined;
      event.locals.hostClass = 'unresolved';
      return resolve(event);
    }

    if (resolution.mode === 'unusable') throw new Error(resolution.message);

    const host = normaliseHost(event.url.host);
    if (resolution.deploymentHosts.has(host)) {
      if (routeClass !== 'central' && routeClass !== 'any') return refuse(404);
      event.locals.projectId = undefined;
      event.locals.hostClass = 'deployment';
      return resolve(event);
    }

    const project = await hostProject(host);
    if (project === 'unavailable') return refuse(503);
    if (project === null || (routeClass !== 'tenant' && routeClass !== 'any')) return refuse(404);
    event.locals.projectId = project;
    event.locals.hostClass = 'tenant';
    return resolve(event);
  };
}

/**
 * A bare refusal, with no body.
 * @param status - The status.
 * @returns The response.
 */
function refuse(status: 404 | 503): Response {
  return new Response(null, { status });
}

/** The handle over this server's configuration, host memo and route table. */
export const projectResolutionHandle: Handle = createProjectResolutionHandle({
  config: projectResolution,
  hostProject: (host) => hostProjects.resolve(host),
  routeHostClass
});
