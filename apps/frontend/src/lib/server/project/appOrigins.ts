/**
 * The origins of the two apps, for a link or a redirect that leaves one app for the other.
 *
 * In `single` mode one host serves both apps, so every such address is a path. In `host` mode the Admin App is served on the central host and each project's Contestant App on the project's own primary host. Neither origin is ever read from the request's host: the central host comes from the configuration and a project's host from the database. The request gives only the scheme and the port, which every host of a deployment shares.
 */

import { log } from '@openvaa/app-shared';
import { redirect } from '@sveltejs/kit';
import { buildRoute } from '#lib/routes/index.ts';
import { normaliseHost } from '#lib/server/project/hostName.ts';
import { centralHostOf, projectResolution } from '#lib/server/project/resolution.ts';
import type { AdminAppHost } from '#lib/auth/index.ts';
import type { RouteOptions } from '#lib/routes/index.ts';

/** What the functions below read of a load's event. `untrack` keeps the read of the URL from making the load rerun on every navigation. */
type OriginEvent = { url: URL; locals: Pick<App.Locals, 'projectId'>; untrack: <TValue>(fn: () => TValue) => TValue };

/**
 * The origin of another host of this deployment: the request's scheme and port with that host.
 * @param url - The request's URL.
 * @param host - A bare host name.
 * @returns The origin.
 */
export function siblingOrigin(url: URL, host: string): string {
  return `${url.protocol}//${host}${url.port ? `:${url.port}` : ''}`;
}

/**
 * Where the Admin App of this request's project is served, when that is not on the request's own host.
 * @param event - The load's event.
 * @returns The central host's origin and the project to name in the path, or `undefined` when a path on the request's own host leads to the Admin App: in `single` mode, and for a request that names no project, which only the central host admits.
 */
export function adminAppHost({ url, locals, untrack }: OriginEvent): AdminAppHost | undefined {
  const resolution = projectResolution();
  if (resolution.mode !== 'host' || !locals.projectId) return undefined;
  return { origin: untrack(() => siblingOrigin(url, centralHostOf(resolution))), project: locals.projectId };
}

/**
 * The address of an Admin App page.
 * @param host - What {@link adminAppHost} answered.
 * @param options - The route and its params.
 * @returns A path when `host` is `undefined`, otherwise an absolute URL on it with the project named in the path.
 */
export function adminAppHref(host: AdminAppHost | undefined, options: RouteOptions): string {
  if (!host) return buildRoute(options);
  return `${host.origin}${buildRoute({ ...(typeof options === 'string' ? { route: options } : options), project: host.project })}`;
}

/**
 * Redirect to an Admin App page, on whichever host serves it.
 * @param status - The redirect's status.
 * @param host - What {@link adminAppHost} answered.
 * @param options - The route and its params.
 */
export function redirectToAdminApp(status: 303 | 307, host: AdminAppHost | undefined, options: RouteOptions): never {
  const location = adminAppHref(host, options);
  // The framework refuses a redirect to another origin unless that origin is named.
  if (host) redirect(status, location, { external: [host.origin] });
  redirect(status, location);
}

/**
 * The origin the project's Contestant App is served on, to prefix to a path of it.
 * @param event - The load's event.
 * @param readHost - Reads the project's verified primary host. Called in `host` mode only.
 * @returns `''` in `single` mode, the origin in `host` mode, and `null` when the project has no usable host or it could not be read.
 */
export async function contestantAppOrigin(
  { url, untrack }: Pick<OriginEvent, 'url' | 'untrack'>,
  readHost: () => Promise<{ type: 'ok'; host: string | null } | { type: 'failure' }>
): Promise<string | null> {
  if (projectResolution().mode !== 'host') return '';
  const read = await readHost();
  if (read.type !== 'ok' || read.host === null) return null;
  const { host } = read;
  if (!isBareHost(host)) {
    log.error("[project hosts] The project's primary host is not a bare host name.");
    return null;
  }
  return untrack(() => siblingOrigin(url, host));
}

/**
 * Whether a value is a host name and nothing else, so that an origin built on it has that host.
 * @param host - The value.
 * @returns `true` for a normalised host name with no port, path, user or scheme.
 */
function isBareHost(host: string): boolean {
  return /^[a-z0-9.-]+$/.test(host) && normaliseHost(host) === host;
}
