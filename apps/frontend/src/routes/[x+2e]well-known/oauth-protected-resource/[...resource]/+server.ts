import { error, json } from '@sveltejs/kit';
import { endpoints } from 'virtual:openvaa/api-extension';
import { EXTENSION_API_ROOT } from '#lib/api/base/universalApiRoutes.ts';
import { programsSwitchedOn } from '#lib/server/admin/programsSwitchedOn.ts';
import { constants } from '#lib/utils/constants.ts';

/** The path of a downstream's endpoints as this route's parameter holds it, with no leading slash. */
const ENDPOINT_PREFIX = `${EXTENSION_API_ROOT.slice(1)}/`;

/**
 * `GET /.well-known/oauth-protected-resource/api/ext/<endpoint>`: names the service that issues the tokens a downstream's endpoint accepts, Supabase Auth's OAuth server, so that a program can sign in (RFC 9728).
 *
 * The answer is 404 unless `CONNECTED_PROGRAMS` is `true` and the endpoint exists.
 */
export function GET({ params, url }) {
  const name = params.resource.startsWith(ENDPOINT_PREFIX) ? params.resource.slice(ENDPOINT_PREFIX.length) : '';
  if (!programsSwitchedOn() || !Object.hasOwn(endpoints, name)) error(404);
  return json({
    resource: `${url.origin}/${ENDPOINT_PREFIX}${name}`,
    authorization_servers: [`${constants.PUBLIC_SUPABASE_URL.replace(/\/+$/, '')}/auth/v1`],
    bearer_methods_supported: ['header']
  });
}
