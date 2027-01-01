/**
 * The per-request decision of whether a project the URL names becomes the request's project.
 *
 * This handle is the only place a client-named project becomes `locals.projectId`. It admits the named project only after the verified session's grants on that project, read from the database, include one of the shapes accepted on the hosts that serve its route. The protected layouts' own admission and the database (`user_can`, row-level security) stay the second line.
 *
 * It runs after the session handler, so `locals.safeGetSession` exists, and before `projectLocalesHandle` and the Paraglide handle, so the locales follow the named project.
 */

import { redirect } from '@sveltejs/kit';
import { ADMIN_GRANTS, hasAnyGrant } from '#lib/auth/index.ts';
import { localePrefixOf } from '#lib/i18n/routing.ts';
import { isProtectedRoute, ROUTE, routeHosts, safeRedirectTarget } from '#lib/routes/index.ts';
import { refuse } from '#lib/server/http/refuse.ts';
import { normaliseProjectId } from '#lib/utils/projectId.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import { acceptedProjects } from './acceptedProjects';
import { listNamedProjectCallerProjects, readNamedProjectGrants } from './namedProjectGrants';
import { projectResolution } from './resolution';
import type { UserProject } from '@openvaa/app-shared';
import type { RequestEvent } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import type { GrantClaim, GrantShape } from '#lib/auth/index.ts';
import type { RouteHosts } from '#lib/routes/index.ts';
import type { ProjectResolutionConfig, ProjectResolutionUnusable } from './resolution';

/** The dependencies of {@link createNamedProjectHandle}. */
export type NamedProjectHandleDeps = {
  /** The deployment's project-resolution configuration, read on every request. */
  config: () => ProjectResolutionConfig | ProjectResolutionUnusable;
  /** The grant shapes that admit a named project, by the hosts a route is served on. A route whose hosts have no entry is left alone. */
  acceptedGrants: Partial<Record<RouteHosts, ReadonlyArray<GrantShape>>>;
  /** The caller's grants on a project, through the request's verified client; `undefined` when the read failed. */
  readGrants: (event: RequestEvent, projectId: string) => Promise<ReadonlyArray<GrantClaim> | undefined>;
  /** The projects the caller reaches; `undefined` when the read failed. */
  listCallerProjects: (event: RequestEvent) => Promise<ReadonlyArray<UserProject> | undefined>;
};

/** The protected Admin App routes that are served to a request with no project: the home, whose layout decides where such a caller goes, and the user's own settings, with the address the two-step sign-in had. Every other protected page reads a project. */
const SERVED_WITHOUT_PROJECT: ReadonlySet<string> = new Set([
  ROUTE.AdminAppHome,
  ROUTE.AdminAppUserSettings,
  ROUTE.AdminAppSecondFactor
]);

/**
 * Create the handle that admits a project named in the URL, or refuses the request.
 *
 * In `single` mode a URL naming the pinned project is served as if unnamed, and one naming any other project answers 404.
 *
 * In `host` mode, on a deployment host and for a route whose hosts have an `acceptedGrants` entry:
 * - a named project with no session is left unset, so the app gate redirects to the login page;
 * - a named project whose grant read fails answers 503, and one the caller's grants do not reach answers a bare 404, as a project that does not exist does;
 * - a protected route naming no project redirects (303) a signed-in caller to the same page of their first accepted project, by name and then id, preferring one that is not archived; with none, a request for the Admin home or the second-factor page continues, and the protected layout asks for an owed second factor, redirects an administrator of an account to the start page and refuses anyone else, while a request for any other protected page redirects (303) to the Admin home. Each redirect is thrown, so that SvelteKit adds the session cookies refreshed earlier in the request.
 *
 * @param deps - The configuration, the accepted grants and the two reads.
 * @returns The handle.
 */
export function createNamedProjectHandle({
  config,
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
    const accepted = acceptedGrants[routeHosts(routeId) ?? 'hostless'];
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
    if (landing) redirect(303, landingPath(event.url.pathname, event.url.search, landing));
    if (SERVED_WITHOUT_PROJECT.has(routeId)) return resolve(event);
    redirect(303, adminHomePath(event.url.pathname));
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
  const candidates = acceptedProjects(projects, accepted);
  return (candidates.find((project) => project.status !== 'archived') ?? candidates[0])?.project_id;
}

/**
 * The landing target of a projectless Admin App request: the same page of the project, `/<locale>/admin/<projectId>/<rest><search>`.
 *
 * - The locale prefix is kept, as its canonical code, when the pathname's part before its first `admin` segment is exactly one segment that is a compiled locale in any letter case; otherwise there is none.
 * - The rest of the path after the `admin` segment and the search string are kept only when, read as `admin/<rest><search>`, they pass `safeRedirectTarget`, the rule the login actions apply to `redirectTo`; otherwise both are dropped and the target is the project's home. So `//`, `\\`, a scheme or a `.` segment never reaches the location.
 *
 * A literal, same-origin path that always starts with a single `/`. It is not built with `buildRoute`: this handle runs before the Paraglide handle, so no request locale exists yet.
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
  const home = `${adminHomePath(pathname)}/${projectId}`;
  if (adminAt < 0) return home;
  const rest = segments.slice(adminAt + 1).join('/');
  if (!safeRedirectTarget(`admin${rest ? `/${rest}` : ''}${search}`)) return home;
  return `${home}${rest ? `/${rest}` : ''}${search}`;
}

/**
 * The Admin home that names no project, `/<locale>/admin`, with the locale prefix kept as {@link landingPath} keeps it.
 * @param pathname - The request's pathname.
 * @returns The path.
 */
export function adminHomePath(pathname: string): string {
  const segments = pathname.split('/').slice(1);
  const adminAt = segments.indexOf('admin');
  const localeCode = adminAt === 1 ? localePrefixOf(pathname) : undefined;
  return `${localeCode ? `/${localeCode}` : ''}/admin`;
}

/** The handle over this server's configuration, admitting a named project on a deployment route with an admin grant. */
export const namedProjectHandle: Handle = createNamedProjectHandle({
  config: projectResolution,
  acceptedGrants: { deployment: ADMIN_GRANTS },
  readGrants: readNamedProjectGrants,
  listCallerProjects: listNamedProjectCallerProjects
});
