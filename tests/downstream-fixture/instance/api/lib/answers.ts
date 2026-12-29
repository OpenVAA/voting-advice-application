import { json } from '@sveltejs/kit';

/** The answer to a request for a project the caller does not reach, or for none. */
export function notFound(): Response {
  return json({ error: 'not_found' }, { status: 404 });
}
