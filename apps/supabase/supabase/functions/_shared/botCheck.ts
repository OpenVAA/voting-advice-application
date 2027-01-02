/**
 * The bot check of a request a visitor makes: a Cloudflare Turnstile token the visitor's browser got, verified with the provider.
 *
 * The check is on while `BOT_CHECK_SECRET` is set. The auth service has the same check of its own, but skips it for a request made with a secret key, which is how the functions call it, so a function that signs a visitor in or mails them a link verifies the token itself.
 *
 * No Deno imports and no URL imports, so the module can be imported by both the Edge Functions and vitest.
 */

import { describeFailure, say } from './failureDetail.ts';
import { isPlainObject } from './guards.ts';
import type { Log, LogFields } from './failureDetail.ts';

/** The provider's verification endpoint. */
export const BOT_CHECK_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** The longest token read. The provider's tokens are at most 2,048 characters. */
const MAX_TOKEN_LENGTH = 2048;

/** How long the provider is waited for. */
const VERIFY_TIMEOUT_MS = 5000;

/**
 * What the check says of one request: `passed`, `failed` when the token is absent or the provider refuses it, and `unavailable` when the provider could not be asked or could not check, which admits nobody.
 */
export type BotCheckResult = 'passed' | 'failed' | 'unavailable';

/** Checks the token of one request, made from `address` when it is known. */
export type BotCheck = (token: unknown, address?: string) => Promise<BotCheckResult>;

/** The provider's error codes that say nothing about the visitor: the secret is missing or wrong, or the provider failed. */
const PROVIDER_FAULTS: ReadonlyArray<unknown> = ['missing-input-secret', 'invalid-input-secret', 'internal-error'];

/**
 * The bot check for a secret, or nothing while the secret is unset, which is the check switched off.
 *
 * Every `unavailable` writes one line that names its cause, and no line carries the token or the address.
 *
 * @param secret - `BOT_CHECK_SECRET` as read from the environment.
 * @param log - The function's logger.
 * @param request - `fetch`, replaceable in tests.
 */
export function botCheckOf(secret: string | undefined, log: Log, request: typeof fetch = fetch): BotCheck | undefined {
  if (!secret) return undefined;
  function unavailable(cause: LogFields): BotCheckResult {
    say({ log }, 'the bot check could not be made', cause);
    return 'unavailable';
  }
  return async (token, address) => {
    if (typeof token !== 'string' || token === '' || token.length > MAX_TOKEN_LENGTH) return 'failed';
    const form = new URLSearchParams({ secret, response: token });
    if (address) form.set('remoteip', address);
    try {
      const response = await request(BOT_CHECK_VERIFY_URL, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS)
      });
      const { status } = response;
      const verdict: unknown = response.ok ? await response.json() : await response.json().catch(() => null);
      const codes = errorCodesOf(verdict);
      const fault = codes.find((code) => PROVIDER_FAULTS.includes(code));
      if (!response.ok || fault) return unavailable({ code: fault ?? codes[0], status });
      return isPlainObject(verdict) && verdict.success === true ? 'passed' : 'failed';
    } catch (error) {
      return unavailable(describeFailure(error));
    }
  };
}

/** The error codes of the provider's answer. */
function errorCodesOf(verdict: unknown): Array<string> {
  const codes = isPlainObject(verdict) ? verdict['error-codes'] : undefined;
  return Array.isArray(codes) ? codes.filter((code) => typeof code === 'string') : [];
}
