/**
 * Which project an Edge Function serves a request for, and the origins the links it mails start with, in each of the two modes a deployment runs its functions in.
 *
 * - `single`: the function serves the one project `PUBLIC_PROJECT_ID` pins, by {@link isDeploymentProject}, and every link starts with `SITE_URL`'s origin.
 * - `host`: the function serves every project with a verified primary host. A Contestant App link starts with that host, under `SITE_URL`'s scheme and port; an Admin App link starts with `ADMIN_ORIGIN`, the central host the Admin App is served on, because a project's own host never serves the Admin App.
 *
 * No request value reaches an origin: the inputs are the deployment's configuration and the host the database stores, which is checked against the host shape again before use.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global; the primary-host lookup is injected, so the module can be imported by both the Edge Functions and vitest.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses. `account-access`, `send-email` and `contestant-admin` decide which project they serve by it and import it by relative path (`../_shared/servedProject.ts`).
 */

import { isDeploymentProject } from './deploymentProject.ts';
import { isUuid } from './guards.ts';
import type { LinkApp } from './signInLink.ts';

/** The mode a function serves requests in, read from `PROJECT_RESOLUTION`, `PUBLIC_PROJECT_ID` and `ADMIN_ORIGIN`. */
export type FunctionMode =
  | { mode: 'single'; pinnedProjectId: string }
  | { mode: 'host'; adminOrigin: string }
  | { mode: 'unusable'; variable: 'PROJECT_RESOLUTION' | 'PUBLIC_PROJECT_ID' | 'ADMIN_ORIGIN' };

/** The decision for one request. `origin` is the project's own, where its Contestant App links start; `adminOrigin` is where the Admin App is served, where its Admin App links start. */
export type ServedProject =
  { served: true; projectId: string; origin: string; adminOrigin: string } | { served: false };

/** The host shape `public.project_domains` admits (`project_domains_host_shape_check`): lower-case DNS labels joined by dots, with no port and no trailing dot. */
const PROJECT_DOMAINS_HOST_SHAPE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;

/** The longest host `project_domains_host_shape_check` admits. */
const PROJECT_DOMAINS_HOST_MAX_LENGTH = 253;

/**
 * The URL of a bare `http:` or `https:` origin.
 *
 * @param value - The configured value
 * @returns The parsed URL, or null when the value is not a URL, is of another scheme, or carries credentials, a path other than `/`, a query or a fragment
 */
function parseBareOrigin(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username !== '' || url.password !== '') return null;
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '') return null;
  return url;
}

/**
 * Read the mode a function serves requests in.
 *
 * Every value is trimmed. An unset or blank `PROJECT_RESOLUTION`, or `single`, is single mode, where `PUBLIC_PROJECT_ID` must be a uuid and `ADMIN_ORIGIN` is not read. `host` is host mode, where `ADMIN_ORIGIN` must be a bare `http:` or `https:` origin and `PUBLIC_PROJECT_ID` is not read. Any other value is unusable.
 *
 * @param env - The three variables as the function's environment holds them
 * @returns The mode, or the variable that makes the configuration unusable
 */
export function readFunctionMode(env: {
  projectResolution: string | undefined;
  publicProjectId: string | undefined;
  adminOrigin: string | undefined;
}): FunctionMode {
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
    mode: Exclude<FunctionMode, { mode: 'unusable' }>;
    siteUrl: string;
    primaryHost: (projectId: string) => Promise<string | null>;
  }
): Promise<ServedProject> {
  const { mode, siteUrl, primaryHost } = options;
  if (typeof projectId !== 'string') return { served: false };
  const canonical = projectId.trim().toLowerCase();
  if (mode.mode === 'single') {
    if (!isDeploymentProject(canonical, mode.pinnedProjectId)) return { served: false };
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
 * The origin a link starts with, by the app it lands in.
 *
 * @param origins - The served project's two origins
 * @param app - The app the link lands in
 * @returns `adminOrigin` for an Admin App link, `origin` for a Contestant App link
 */
export function linkOrigin(origins: { origin: string; adminOrigin: string }, app: LinkApp): string {
  return app === 'admin' ? origins.adminOrigin : origins.origin;
}
