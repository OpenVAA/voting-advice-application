/**
 * The `redirect_uri` a bank-ID flow names to the identity provider, in the authorization request and again in the token request.
 */

import { ROUTE } from '#lib/routes/route.ts';
import { siblingOrigin } from '#lib/server/project/appOrigins.ts';
import { centralHostOf } from '#lib/server/project/resolution.ts';
import type { ProjectResolutionConfig } from '#lib/server/project/resolution.ts';

/**
 * The callback the identity provider sends the browser back to for a flow started by a request.
 *
 * In `single` mode it is the request origin's own callback. In `host` mode every tenant host names the one callback on the central host, so the provider registers a single URI: the request's scheme and port, the central host and the central callback path.
 * @param options - `resolution`: the deployment's usable project-resolution configuration; `url`: the request's URL.
 * @returns The absolute callback URL.
 */
export function oidcRedirectUri({ resolution, url }: { resolution: ProjectResolutionConfig; url: URL }): string {
  if (resolution.mode === 'single') return new URL(ROUTE.ContestantAppIdentityProviderCallback, url.origin).href;
  return new URL(ROUTE.ContestantAppIdentityProviderCentralCallback, siblingOrigin(url, centralHostOf(resolution)))
    .href;
}
