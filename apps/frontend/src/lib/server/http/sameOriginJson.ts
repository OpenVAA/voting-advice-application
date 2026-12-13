/**
 * The one cross-site guard of the server's JSON endpoints that browsers call with `fetch`, and the request preamble built on it.
 *
 * SvelteKit's own `checkOrigin` covers form posts only, not JSON bodies, so these two checks are the only defence against a cross-site post for such an endpoint. {@link readSameOriginJson} runs them, with the size cap and the JSON parse, in the same order for each endpoint that reads a capped body: the relay, the client error handler and the identity-provider registration.
 *
 * Tested in `sameOriginJson.test.ts`.
 */
import { readCappedBody } from './readCappedBody';

/** The media type a JSON endpoint accepts. */
const JSON_MEDIA_TYPE = 'application/json';

/**
 * Whether the request comes from a page of this origin: by `Sec-Fetch-Site` when the browser sent it, otherwise by `Origin`.
 * @param headers - The request's headers.
 * @param ownOrigin - The server's own origin.
 * @returns `true` when `Sec-Fetch-Site` is `same-origin`, or, without that header, when `Origin` equals `ownOrigin`.
 */
export function isSameOriginRequest(headers: Headers, ownOrigin: string): boolean {
  const fetchSite = headers.get('sec-fetch-site');
  if (fetchSite !== null) return fetchSite === 'same-origin';
  const requestOrigin = headers.get('origin');
  return requestOrigin !== null && requestOrigin === ownOrigin;
}

/**
 * Whether the request's body is declared as JSON: the media type of `Content-Type`, the part before any parameter, trimmed and in lower case, is `application/json`.
 * @param headers - The request's headers.
 * @returns `true` when it is.
 */
export function isJsonRequest(headers: Headers): boolean {
  const mediaType = headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  return mediaType === JSON_MEDIA_TYPE;
}

/**
 * Read the JSON body of a same-origin request, stopping at the first check that fails: same origin (403), the JSON media type (415), a declared `Content-Length` over the cap (413, the body left unread), the capped read (413 over the cap, 400 unreadable or not UTF-8) and the JSON parse (400).
 *
 * @param request - The request.
 * @param origin - The server's own origin.
 * @param maxBytes - The most bytes read from the body.
 * @returns The parsed JSON, of any shape, or the status to answer with.
 */
export async function readSameOriginJson(
  request: Request,
  origin: string,
  maxBytes: number
): Promise<{ json: unknown } | { status: 400 | 403 | 413 | 415 }> {
  const { headers } = request;
  if (!isSameOriginRequest(headers, origin)) return { status: 403 };
  if (!isJsonRequest(headers)) return { status: 415 };
  const declaredLength = headers.get('content-length');
  if (declaredLength !== null && Number(declaredLength) > maxBytes) return { status: 413 };

  const body = await readCappedBody(request, maxBytes);
  if ('status' in body) return body;
  try {
    return { json: JSON.parse(body.text) };
  } catch {
    return { status: 400 };
  }
}
