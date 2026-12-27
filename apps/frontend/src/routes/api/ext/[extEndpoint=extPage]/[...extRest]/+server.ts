import { error } from '@sveltejs/kit';
import { endpoints } from 'virtual:openvaa/api-extension';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * The one dispatcher of a downstream's API endpoints, `/api/ext/<endpoint>[/<rest>]`, for every HTTP method.
 *
 * The endpoints come from the registry the admin-extension Vite plugin builds from the overlay's `api/`. A name that is not an own key of it answers 404, and a method the endpoint has no function for answers 405 naming the ones it has. A HEAD request is answered by `GET` when the endpoint has no `HEAD`.
 *
 * Nothing here decides who may call an endpoint: each endpoint checks its own caller.
 */
export async function fallback(event: RequestEvent): Promise<Response> {
  const name = event.params.extEndpoint ?? '';
  if (!Object.hasOwn(endpoints, name)) error(404);
  const endpoint = endpoints[name];
  const { method } = event.request;
  const handler = endpoint[method] ?? (method === 'HEAD' ? endpoint.GET : undefined);
  if (!handler) return new Response(null, { status: 405, headers: { allow: Object.keys(endpoint).join(', ') } });
  return handler(event);
}
