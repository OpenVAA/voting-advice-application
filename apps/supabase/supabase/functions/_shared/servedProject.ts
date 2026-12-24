/**
 * Which project an Edge Function serves a request for, and the origins the links it mails start with, in each of the two modes a deployment runs its functions in.
 *
 * - `single`: the function serves the one project `PUBLIC_PROJECT_ID` pins, and every link starts with `SITE_URL`'s origin.
 * - `host`: the function serves every project with a verified primary host. A Contestant App link starts with that host, under `SITE_URL`'s scheme and port; an Admin App link starts with `ADMIN_ORIGIN`, the central host the Admin App is served on, because a project's own host never serves the Admin App.
 *
 * No request value reaches an origin: the inputs are the deployment's configuration and the host the database stores, which is checked against the host shape again before use.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global; the primary-host and status lookups are injected, so the module can be imported by both the Edge Functions and vitest.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses. `account-access`, `send-email`, `contestant-admin`, `support-notify` and `mass-mail` decide which project they serve by it and import it by relative path (`../_shared/servedProject.ts`).
 */

import { isUuid, parseBareOrigin } from './guards.ts';
import type { LinkApp } from './signInLink.ts';

/** The mode a function serves requests in, read from `PROJECT_RESOLUTION`, `PUBLIC_PROJECT_ID` and `ADMIN_ORIGIN`. */
export type ProjectResolution =
  | { mode: 'single'; pinnedProjectId: string }
  | { mode: 'host'; adminOrigin: string }
  | { mode: 'unusable'; variable: 'PROJECT_RESOLUTION' | 'PUBLIC_PROJECT_ID' | 'ADMIN_ORIGIN' };

/** A project the function serves, with the origins its links start with. */
export interface ServedProject {
  served: true;
  /** The project's canonical lower-case uuid. */
  projectId: string;
  /** The project's own origin, where its Contestant App links start. */
  origin: string;
  /** The origin the Admin App is served on, where its Admin App links start. */
  adminOrigin: string;
}

/** The decision for one request: the served project, or that the function does not serve it. */
export type ServedProjectDecision = ServedProject | { served: false };

/**
 * Decide whether a function serves the project a request names, and with which origins.
 *
 * In single mode the pinned project is served and both origins are `SITE_URL`'s; the lookup is not called. In host mode a uuid is looked up, a project with no primary host is not served, and a served project's `origin` is {@link projectOrigin} of its host and its `adminOrigin` the mode's.
 *
 * @param projectId - The project the request names, of any type
 * @param options.mode - The function's usable mode
 * @param options.siteUrl - The deployment's `SITE_URL`
 * @param options.primaryHost - The lookup of a project's verified primary host, answering null when it has none or is not served
 * @returns The decision, with the project's canonical lower-case uuid when served
 * @throws {Error} When the lookup rejects, when it answers a host not of the host shape, and when `siteUrl` is not a bare origin
 */
export async function resolveServedProject(
  projectId: unknown,
  options: {
    mode: Exclude<ProjectResolution, { mode: 'unusable' }>;
    siteUrl: string;
    primaryHost: (projectId: string) => Promise<string | null>;
  }
): Promise<ServedProjectDecision> {
  const { mode, siteUrl, primaryHost } = options;
  if (typeof projectId !== 'string') return { served: false };
  const canonical = projectId.trim().toLowerCase();
  if (mode.mode === 'single') {
    if (canonical !== mode.pinnedProjectId) return { served: false };
    const site = parseBareOrigin(siteUrl);
    if (site === null) throw new Error('SITE_URL is not a bare http or https origin.');
    return { served: true, projectId: canonical, origin: site.origin, adminOrigin: site.origin };
  }
  if (!isUuid(canonical)) return { served: false };
  const host = await primaryHost(canonical);
  if (host === null) return { served: false };
  return {
    served: true,
    projectId: canonical,
    origin: projectOrigin({ siteUrl, primaryHost: host }),
    adminOrigin: mode.adminOrigin
  };
}

/**
 * The origin of a project's own host: `SITE_URL`'s scheme, the stored primary host and `SITE_URL`'s port.
 *
 * @param siteUrl - The deployment's `SITE_URL`
 * @param primaryHost - The project's verified primary host, as the database stores it
 * @returns `<scheme>://<primaryHost>[:<port>]`
 * @throws {Error} When `siteUrl` is not a bare `http:` or `https:` origin, or `primaryHost` is not of the `project_domains` host shape
 */
export function projectOrigin({ siteUrl, primaryHost }: { siteUrl: string; primaryHost: string }): string {
  const site = parseBareOrigin(siteUrl);
  if (site === null) throw new Error('SITE_URL is not a bare http or https origin.');
  if (primaryHost.length > PROJECT_DOMAINS_HOST_MAX_LENGTH || !PROJECT_DOMAINS_HOST_SHAPE.test(primaryHost)) {
    throw new Error('The primary host is not of the project_domains host shape.');
  }
  return `${site.protocol}//${primaryHost}${site.port === '' ? '' : `:${site.port}`}`;
}

/** The host shape `public.project_domains` admits (`project_domains_host_shape_check`): lower-case DNS labels joined by dots, with no port and no trailing dot. */
const PROJECT_DOMAINS_HOST_SHAPE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;

/** The longest host `project_domains_host_shape_check` admits. */
const PROJECT_DOMAINS_HOST_MAX_LENGTH = 253;

/**
 * Decide whether a request names a project a function in host mode serves without an origin, for an operation that builds no link: one {@link resolveServedProject} does not serve for want of a verified primary host.
 *
 * Only host mode has such projects, and an archived one is not among them. The lookup is called in host mode alone, and for a uuid alone.
 *
 * @param projectId - The project the request names, of any type
 * @param options.mode - The function's mode, an unusable one included
 * @param options.projectStatus - The lookup of a project's status, answering null when there is no such project
 * @returns The project's canonical lower-case uuid with a null origin; null outside host mode, for a value that is no uuid, for an unknown project and for an archived one
 * @throws {Error} When the lookup rejects
 */
export async function resolveHostlessProject(
  projectId: unknown,
  options: {
    mode: ProjectResolution;
    projectStatus: (projectId: string) => Promise<string | null>;
  }
): Promise<{ projectId: string; origin: null } | null> {
  const { mode, projectStatus } = options;
  if (mode.mode !== 'host') return null;
  const canonical = typeof projectId === 'string' ? projectId.trim().toLowerCase() : null;
  if (!isUuid(canonical)) return null;
  const status = await projectStatus(canonical);
  return status === null || status === 'archived' ? null : { projectId: canonical, origin: null };
}

/**
 * Read the mode a function serves requests in.
 *
 * Every value is trimmed. An unset or blank `PROJECT_RESOLUTION`, or `single`, is single mode, where `PUBLIC_PROJECT_ID` must be a uuid and `ADMIN_ORIGIN` is not read. `host` is host mode, where `ADMIN_ORIGIN` must be a bare `http:` or `https:` origin and `PUBLIC_PROJECT_ID` is not read. Any other value is unusable.
 *
 * @param env - The three variables as the function's environment holds them
 * @returns The mode, or the variable that makes the configuration unusable
 */
export function readProjectResolution(env: {
  projectResolution: string | undefined;
  publicProjectId: string | undefined;
  adminOrigin: string | undefined;
}): ProjectResolution {
  const resolution = typeof env.projectResolution === 'string' ? env.projectResolution.trim() : '';
  if (resolution === '' || resolution === 'single') {
    const pinned = typeof env.publicProjectId === 'string' ? env.publicProjectId.trim() : '';
    if (!isUuid(pinned)) return { mode: 'unusable', variable: 'PUBLIC_PROJECT_ID' };
    return { mode: 'single', pinnedProjectId: pinned.toLowerCase() };
  }
  if (resolution === 'host') {
    const admin = parseBareOrigin(typeof env.adminOrigin === 'string' ? env.adminOrigin.trim() : '');
    if (admin === null) return { mode: 'unusable', variable: 'ADMIN_ORIGIN' };
    return { mode: 'host', adminOrigin: admin.origin };
  }
  return { mode: 'unusable', variable: 'PROJECT_RESOLUTION' };
}

/**
 * The origin a link starts with, by the app it lands in.
 *
 * @param origins - The served project's two origins
 * @param app - The app the link lands in
 * @returns `adminOrigin` for an Admin App link, `origin` for a Contestant App link
 */
export function linkOrigin(origins: { origin: string; adminOrigin: string }, app: LinkApp): string {
  return app === 'admin' ? origins.adminOrigin : origins.origin;
}
