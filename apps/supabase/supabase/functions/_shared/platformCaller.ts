/**
 * The caller check of a function the database alone calls: the request must present a service-role key, which `private.platform_request` sends.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest.
 *
 * SHARED. `support-notify` and `mass-mail` import it by relative path.
 */

import { constantTimeEqual } from './constantTimeEqual.ts';
import { bearerToken } from './guards.ts';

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
