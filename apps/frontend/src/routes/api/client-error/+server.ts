import { handleClientErrorRequest } from '#lib/server/clientErrors/runtime.ts';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * The endpoint the browser sends client error reports to.
 *
 * It owns no logic: the handler judges the request and decides the status. The endpoint reads only the request, the server's origin and the request's project, never the client's address or cookies.
 *
 * @returns An empty `Response` with the handler's status: 204, 400, 403, 413, 415 or 429.
 */
export async function POST({ request, url, locals }: RequestEvent): Promise<Response> {
  const status = await handleClientErrorRequest(request, url.origin, locals.projectId);
  return new Response(null, { status });
}
