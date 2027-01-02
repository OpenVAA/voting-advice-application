/**
 * The bot check of a request a visitor makes: a Cloudflare Turnstile token the visitor's browser got, verified with the provider.
 *
 * The check is on while `CAPTCHA_SECRET` is set. The auth service has the same check of its own, but skips it for a request made with a secret key, which is how the functions call it, so a function that signs a visitor in or mails them a link verifies the token itself.
 *
 * No Deno imports and no URL imports, so the module can be imported by both the Edge Functions and vitest.
 */

/** The provider's verification endpoint. */
export const BOT_CHECK_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** The longest token read. The provider's tokens are at most 2,048 characters. */
const MAX_TOKEN_LENGTH = 2048;

/** How long the provider is waited for. */
const VERIFY_TIMEOUT_MS = 5000;

/**
 * What the check says of one request: `passed`, `failed` when the token is absent or the provider refuses it, and `unavailable` when the provider could not be asked, which admits nobody.
 */
export type BotCheckResult = 'passed' | 'failed' | 'unavailable';

/** Checks the token of one request, made from `address` when it is known. */
export type BotCheck = (token: unknown, address?: string) => Promise<BotCheckResult>;

/**
 * The bot check for a secret, or nothing while the secret is unset, which is the check switched off.
 * @param secret - `CAPTCHA_SECRET` as read from the environment.
 * @param request - `fetch`, replaceable in tests.
 */
export function botCheckOf(secret: string | undefined, request: typeof fetch = fetch): BotCheck | undefined {
  if (!secret) return undefined;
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
      if (!response.ok) return 'unavailable';
      const verdict: unknown = await response.json();
      return typeof verdict === 'object' && verdict !== null && (verdict as { success?: unknown }).success === true
        ? 'passed'
        : 'failed';
    } catch {
      return 'unavailable';
    }
  };
}
