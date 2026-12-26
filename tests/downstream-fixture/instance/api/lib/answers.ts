import { json } from '@sveltejs/kit';

/** The refusal of a request with no accepted token, naming where a program learns how to get one. */
export function unauthorized(origin: string): Response {
  return json(
    { error: 'unauthorized' },
    { status: 401, headers: { 'www-authenticate': `Bearer resource_metadata="${origin}/api/ext/preview/metadata"` } }
  );
}
