/**
 * The caller check of a function the database alone calls: the request must present a service-role key, which `private.platform_request` sends, and name one row by its id.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest.
 *
 * SHARED. `claimedNotice.ts` and `mass-mail` import it by relative path.
 */

import { constantTimeEqual } from './constantTimeEqual.ts';
import { describeFailure, say } from './failureDetail.ts';
import { bearerToken, isPlainObject, isUuid } from './guards.ts';
import type { Log } from './failureDetail.ts';

/**
 * The values a request presents as keys: its `apikey` header, and the token of an `Authorization: Bearer` header.
 *
 * @param headers - The two headers, each null when absent
 * @returns The non-empty values, the `apikey` first
 */
export function presentedKeysOf(headers: { apikey: string | null; authorization: string | null }): Array<string> {
  return [headers.apikey, bearerToken(headers.authorization)].filter(
    (key): key is string => key !== null && key !== ''
  );
}

/**
 * Whether any presented value equals any service-role key. Every pair is compared in constant time and every comparison runs, so the time taken does not tell which value, or which key, was close.
 *
 * @param presented - The values the request presented, from {@link presentedKeysOf}
 * @param keys - The service-role keys the platform injects
 */
export function presentsServiceRoleKey(presented: ReadonlyArray<string>, keys: ReadonlyArray<string>): boolean {
  let match = false;
  for (const value of presented) {
    for (const key of keys) {
      if (key === '') continue;
      match = constantTimeEqual(value, key) || match;
    }
  }
  return match;
}

/** What a request to a function the database calls gives it: the body, read only when asked for, and the values presented as keys. */
export interface PlatformRequest {
  /** Reads the body as JSON; it rejects for a body that is not JSON and for a method other than POST. */
  readBody: () => Promise<unknown>;
  presentedKeys: Array<string>;
}

/** The {@link PlatformRequest} of an HTTP request. */
export function platformRequestOf(req: Request): PlatformRequest {
  return {
    readBody: async () => {
      if (req.method !== 'POST') throw new Error('not a POST');
      return await req.json();
    },
    presentedKeys: presentedKeysOf({
      apikey: req.headers.get('apikey'),
      authorization: req.headers.get('Authorization')
    })
  };
}

/** The id a request names, or why the request is refused and the HTTP status of that. */
export type PlatformRequestId =
  { id: string } | { refused: 'unauthorized' | 'bad-request' | 'internal'; status: number };

/**
 * Admit a request of the database's: check its key, then read the one id its body names.
 *
 * @param readBody - Reads the body; called only after the caller presented a service-role key
 * @param presentedKeys - The values the request presented as keys
 * @param serviceRoleKeys - The service-role keys the platform injects; it may throw on a deployment whose key is not configured, which is logged
 * @param key - The body's member that holds the id
 * @param log - The function's logger
 * @returns The id, or `unauthorized` (401), `bad-request` (400) for a body that names no uuid, or `internal` (500) when the keys could not be read
 */
export async function platformRequestId({
  readBody,
  presentedKeys,
  serviceRoleKeys,
  key,
  log
}: PlatformRequest & { serviceRoleKeys: () => Array<string>; key: string; log: Log }): Promise<PlatformRequestId> {
  try {
    if (!presentsServiceRoleKey(presentedKeys, serviceRoleKeys())) return { refused: 'unauthorized', status: 401 };
  } catch (error) {
    say({ log }, 'the service-role keys could not be read', describeFailure(error));
    return { refused: 'internal', status: 500 };
  }
  const body = await readBody().catch(() => null);
  const id = isPlainObject(body) ? body[key] : null;
  return isUuid(id) ? { id } : { refused: 'bad-request', status: 400 };
}
