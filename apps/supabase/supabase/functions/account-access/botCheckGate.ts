/**
 * The bot check of the requests that mail a link to an address a visitor types: `request-link` and `request-recovery`.
 *
 * No Deno imports and no URL imports, so the module can be imported by both the Edge Function and vitest.
 */

import { callerAddress } from './callerLimit.ts';
import { BOT_CHECK_FAILED_BODY, BOT_CHECK_UNAVAILABLE_BODY } from './contract.ts';
import type { BotCheck } from '../_shared/botCheck.ts';
import type { ParsedRequest } from './contract.ts';

/** The refusal of a request whose bot check did not pass. */
export type BotCheckRefusal =
  { status: 422; body: typeof BOT_CHECK_FAILED_BODY } | { status: 503; body: typeof BOT_CHECK_UNAVAILABLE_BODY };

/**
 * Check the token of a request that mails a link, for the address the request came from.
 *
 * The check does not read the address or the code the request names, so neither its answer nor its timing says anything about them.
 *
 * @param check - The deployment's bot check, absent while it is off.
 * @param request - The parsed request.
 * @param headers - The request's headers.
 * @returns Nothing when the request may go on; else 422 for a token the provider refuses and 503 when the provider could not be asked.
 */
export async function botCheckRefusal(
  check: BotCheck | undefined,
  request: ParsedRequest,
  headers: Headers
): Promise<BotCheckRefusal | null> {
  if (!check || (request.operation !== 'request-link' && request.operation !== 'request-recovery')) return null;
  const result = await check(request.botCheckToken, callerAddress(headers) ?? undefined);
  if (result === 'passed') return null;
  return result === 'failed'
    ? { status: 422, body: BOT_CHECK_FAILED_BODY }
    : { status: 503, body: BOT_CHECK_UNAVAILABLE_BODY };
}
