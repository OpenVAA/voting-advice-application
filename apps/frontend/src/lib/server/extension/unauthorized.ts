import { json } from '@sveltejs/kit';
import { EXTENSION_API_ROOT } from '#lib/api/base/universalApiRoutes.ts';
import { programsSwitchedOn } from '#lib/server/admin/programsSwitchedOn.ts';
import type { RequestEvent } from '@sveltejs/kit';

/** The path under which a program finds the document that says how to sign in for an endpoint (RFC 9728): this, then the endpoint's own path. */
const RESOURCE_METADATA_PATH = '/.well-known/oauth-protected-resource';

/**
 * The answer of a downstream's API endpoint to a request whose caller `readBearerCaller` did not accept: a 401 that tells a program where to learn how to sign in. A program asks for it before it has any token, some of them with a GET, so an endpoint that programs sign in to answers a GET without a token with this too.
 *
 * While `CONNECTED_PROGRAMS` is not `true` no program can sign in, and the answer names no place.
 * @param event - The endpoint's request event.
 * @returns The 401 response.
 */
export function unauthorized({ params, url }: Pick<RequestEvent, 'params' | 'url'>): Response {
  const metadata = `${url.origin}${RESOURCE_METADATA_PATH}${EXTENSION_API_ROOT}/${params.extEndpoint}`;
  const challenge = programsSwitchedOn() ? `Bearer resource_metadata="${metadata}"` : 'Bearer';
  return json({ error: 'unauthorized' }, { status: 401, headers: { 'www-authenticate': challenge } });
}
