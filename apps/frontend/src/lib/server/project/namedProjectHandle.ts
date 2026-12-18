/**
 * The per-request decision of whether a project the URL names becomes the request's project.
 *
 * This handle is the only place a client-named project becomes `locals.projectId`. It admits the named project only after the verified session's grants on that project, read from the database, include one of the shapes its route class accepts. The protected layouts' own admission and the database (`user_can`, row-level security) stay the second line.
 *
 * It runs after the session handler, so `locals.safeGetSession` exists, and before the default-locale and Paraglide handles, so the default locale follows the named project.
 */

import { ADMIN_GRANTS, hasAnyGrant } from '#lib/auth/index.ts';
import { isLocale } from '#lib/paraglide/runtime.js';
import { isProtectedRoute, routeHostClass, safeRedirectTarget } from '#lib/routes/index.ts';
import { normaliseProjectId } from '#lib/utils/projectId.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import { listNamedProjectCallerProjects, readNamedProjectGrants } from './namedProjectGrants';
import { projectResolution } from './resolution';
import type { UserProject } from '@openvaa/app-shared';
import type { RequestEvent } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import type { GrantClaim, GrantShape } from '#lib/auth/index.ts';
import type { HostRouteClass } from '#lib/routes/index.ts';
import type { ProjectResolutionConfig, ProjectResolutionUnusable } from './resolution';

/** The dependencies of {@link createNamedProjectHandle}. */
export type NamedProjectHandleDeps = {
  /** The deployment's project-resolution configuration, read on every request. */
  config: () => ProjectResolutionConfig | ProjectResolutionUnusable;
  /** The host class of a route id. */
  routeHostClass: (routeId: string | null) => HostRouteClass | undefined;
  /** The grant shapes that admit a named project, per route class. A class with no entry is left alone. */
  acceptedGrants: Partial<Record<HostRouteClass, ReadonlyArray<GrantShape>>>;
  /** The caller's grants on a project, through the request's verified client; `undefined` when the read failed. */
  readGrants: (event: RequestEvent, projectId: string) => Promise<ReadonlyArray<GrantClaim> | undefined>;
  /** The projects the caller reaches; `undefined` when the read failed. */
  listCallerProjects: (event: RequestEvent) => Promise<ReadonlyArray<UserProject> | undefined>;
};

/**
 * Create the handle that admits a project named in the URL, or refuses the request.
 *
 * In `single` mode a URL naming the pinned project is served as if unnamed, and one naming any other project answers 404.
 *
 * In `host` mode, on a deployment host and for a route class with an `acceptedGrants` entry:
 * - a named project with no session is left unset, so the app gate redirects to the login page;
 * - a named project whose grant read fails answers 503, and one the caller's grants do not reach answers a bare 404, as a project that does not exist does;
 * - a protected route naming no project redirects (303) a signed-in caller to the same page of their first accepted project, by name and then id, preferring one that is not archived; with none the request continues and the protected layout refuses it.
 *
 * @param deps - The configuration, the route table, the accepted grants and the two reads.
 * @returns The handle.
 */
export function createNamedProjectHandle({
  config,
  routeHostClass,
  acceptedGrants,
  readGrants,
  listCallerProjects
}: NamedProjectHandleDeps): Handle {
  return async ({ event, resolve }) => {
    const named = event.params.project === undefined ? undefined : normaliseProjectId(event.params.project);
    const resolution = config();

    if (resolution.mode === 'single') {
      if (named !== undefined && named !== event.locals.projectId) return refuse(404);
      return resolve(event);
    }

    if (event.locals.hostClass !== 'deployment') return resolve(event);
    const routeId = event.route.id;
    const accepted = acceptedGrants[routeHostClass(routeId) ?? 'hostless'];
    if (!accepted) return resolve(event);

    if (named !== undefined) {
      const { session } = await event.locals.safeGetSession();
      if (!session) return resolve(event);
      const grants = await readGrants(event, named);
      if (!grants) return refuse(503);
      if (!hasAnyGrant(grants, accepted)) return refuse(404);
      event.locals.projectId = named;
      return resolve(event);
    }

    if (routeId === null || !isProtectedRoute(routeId)) return resolve(event);
    const { session } = await event.locals.safeGetSession();
    if (!session) return resolve(event);
    const projects = await listCallerProjects(event);
    if (!projects) return refuse(503);
    const landing = firstAcceptedProject(projects, accepted);
    if (!landing) return resolve(event);
    return new Response(null, {
      status: 303,
      headers: { location: landingPath(event.url.pathname, event.url.search, landing) }
    });
  };
}

/**
 * The first project whose role is one of the accepted shapes, ordered by stored name and then id. A project that is not archived comes first; an archived one is chosen only when no other is accepted.
 * @param projects - The caller's projects.
 * @param accepted - The accepted grant shapes.
 * @returns The project's id, or `undefined` when none is accepted.
 */
function firstAcceptedProject(
  projects: ReadonlyArray<UserProject>,
  accepted: ReadonlyArray<GrantShape>
): string | undefined {
  const [first] = projects
    .filter((project) => hasAnyGrant([{ ...project.role, target_type: null, target_id: null }], accepted))
    .sort(
      (a, b) =>
        Number(a.status === 'archived') - Number(b.status === 'archived') ||
        compare(a.name, b.name) ||
        compare(a.project_id, b.project_id)
    );
  return first?.project_id;
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The landing target of a projectless Admin App request: the same page of the project, `/<locale>/admin/<projectId>/<rest><search>`.
 *
 * - The locale prefix is kept when the pathname's part before its first `admin` segment is exactly one segment that is a supported locale; otherwise there is none.
 * - The rest of the path after the `admin` segment and the search string are kept only when, read as `admin/<rest><search>`, they pass `safeRedirectTarget`, the rule the login actions apply to `redirectTo`; otherwise both are dropped and the target is the project's home. So `//`, `\\`, a scheme or a `.` segment never reaches the location.
 *
 * A literal, same-origin path that always starts with a single `/`. It is not built with `buildRoute`: this handle runs before the Paraglide handle, so no request locale exists yet, and a locale prefix the visitor typed is kept as typed.
 * @param pathname - The request's pathname.
 * @param search - The request's search string, empty or starting with `?`.
 * @param projectId - A canonical project id.
 * @returns The path.
 * @throws When `projectId` is not a canonical uuid.
 */
export function landingPath(pathname: string, search: string, projectId: string): string {
  if (!isCanonicalUuid(projectId)) throw new Error('landingPath: the project id is not a canonical uuid.');
  const segments = pathname.split('/').slice(1);
  const adminAt = segments.indexOf('admin');
  const prefix = adminAt < 0 ? [] : segments.slice(0, adminAt);
  const locale = prefix.length === 1 && isLocale(prefix[0]) ? `/${prefix[0]}` : '';
  const home = `${locale}/admin/${projectId}`;
  if (adminAt < 0) return home;
  const rest = segments.slice(adminAt + 1).join('/');
  if (!safeRedirectTarget(`admin${rest ? `/${rest}` : ''}${search}`)) return home;
  return `${home}${rest ? `/${rest}` : ''}${search}`;
}

/**
 * A bare refusal, with no body.
 * @param status - The status.
 * @returns The response.
 */
function refuse(status: 404 | 503): Response {
  return new Response(null, { status });
}

/** The handle over this server's configuration and route table, admitting a named project on a central route with an admin grant. */
export const namedProjectHandle: Handle = createNamedProjectHandle({
  config: projectResolution,
  routeHostClass,
  acceptedGrants: { central: ADMIN_GRANTS },
  readGrants: readNamedProjectGrants,
  listCallerProjects: listNamedProjectCallerProjects
});
