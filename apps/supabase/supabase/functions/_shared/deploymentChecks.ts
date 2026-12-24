/**
 * The two questions asked of a deployment before any sign-in or recovery link is issued, how they are asked of the auth service, and for how long a yes may be believed.
 *
 * Pure functions and constants with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest. Where the auth service is and the key it is asked with are a parameter: the caller reads the environment.
 *
 * SHARED. `account-access` asks both questions before a contestant's own link and `contestant-admin` before an admin's, so a deployment that must not issue links issues none on either path.
 *
 * A link proves control of an address only on a deployment whose auth service creates no account for an unproven one. The database cannot see how the auth service is configured, so the function asks the served settings and issues nothing when the answer is not a clear yes.
 */

import { isPlainObject } from './guards.ts';
import { isRedirectAdmitted } from './signInLink.ts';

/** How long a positive answer to "is public sign-up closed" is believed. A deployment reopened later stops being served links within this time. */
export const SIGN_UP_CHECK_TTL_MS = 60000;

/** How long a positive answer to "does the auth service admit this confirm page URL" is believed. */
export const REDIRECT_CHECK_TTL_MS = 600000;

/**
 * Whether the served auth settings say that an address is confirmed only by a mail round trip.
 *
 * @param settings - The decoded body of the auth service's settings endpoint, of any shape
 * @returns True only when `settings` is an object whose `disable_signup` is the boolean `true` and whose `mailer_autoconfirm` is the boolean `false`; false for a missing key, a string, null and a non-object
 */
export function isSignUpClosed(settings: unknown): boolean {
  if (!isPlainObject(settings)) return false;
  const { disable_signup: disableSignup, mailer_autoconfirm: mailerAutoconfirm } = settings;
  return disableSignup === true && mailerAutoconfirm === false;
}

/** A memory of positive answers, each believed for a bounded time. */
export interface ExpiringPositive {
  /** Whether a positive answer for the key was remembered less than the lifetime ago. */
  isFresh(key: string): boolean;
  /** Remember, as of now, a positive answer for the key. */
  remember(key: string): void;
}

/**
 * Create a memory of positive answers.
 *
 * It holds, per key, the time a positive answer was remembered. It has no way to remember a negative answer, so a refusal is asked again on the next request, and an entry past its lifetime is dropped when the next answer is remembered.
 *
 * @param ttlMs - The lifetime of a remembered answer, in milliseconds
 * @param now - The clock, in milliseconds
 * @returns The memory
 */
export function createExpiringPositive(ttlMs: number, now: () => number): ExpiringPositive {
  const rememberedAt = new Map<string, number>();
  function isWithinLifetime(at: number, current: number): boolean {
    return current >= at && current - at < ttlMs;
  }

  return {
    isFresh(key) {
      const at = rememberedAt.get(key);
      return at !== undefined && isWithinLifetime(at, now());
    },
    remember(key) {
      const current = now();
      for (const [other, at] of rememberedAt) {
        if (!isWithinLifetime(at, current)) rememberedAt.delete(other);
      }
      rememberedAt.set(key, current);
    }
  };
}

/** How long a request to the auth service may take before it counts as a failure. */
export const AUTH_REQUEST_TIMEOUT_MS = 10000;

/** The key the sign-up answer is remembered under. There is one auth service per deployment, so one key. */
const SIGN_UP_KEY = 'sign-up';

/** A token no user holds. The redirect question is about where the auth service would send the browser, not about the token. */
const REDIRECT_QUESTION_TOKEN = 'account-access-redirect-question';

/** Where the auth service is asked: the project's API URL and the publishable key. */
export interface AuthServiceAccess {
  url: string;
  apikey: string;
}

/** What a check is made with: where the auth service is, read when a question is asked, and, for a test, the clock and the fetch. */
export interface DeploymentCheckOptions {
  /** Where the auth service is and the key it is asked with. Called once per question that is not answered from memory. */
  access: () => AuthServiceAccess;
  /** The clock, in milliseconds. */
  now?: () => number;
  /** The fetch the question is asked with. */
  fetch?: typeof fetch;
}

/**
 * Create the check of whether public sign-up is closed, with its own memory of a yes.
 *
 * A worker serves many requests, so the check is made once per worker and outlives a request. It remembers a yes for {@link SIGN_UP_CHECK_TTL_MS} and never a no, so a deployment whose sign-up is reopened stops being served links within that time.
 *
 * @param options - Where the auth service is, and the clock and the fetch
 * @returns A question that resolves true only when the served settings say sign-up is closed, as {@link isSignUpClosed} reads them, and false for any other answer, an unsuccessful status included. It rejects when the request fails or times out.
 */
export function createSignUpCheck({
  access,
  now = () => Date.now(),
  fetch: ask = (input, init) => fetch(input, init)
}: DeploymentCheckOptions): () => Promise<boolean> {
  const memory = createExpiringPositive(SIGN_UP_CHECK_TTL_MS, now);
  return async () => {
    if (memory.isFresh(SIGN_UP_KEY)) return true;
    const { url, apikey } = access();
    const response = await ask(`${url}/auth/v1/settings`, {
      headers: { apikey },
      signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS)
    });
    if (!response.ok) {
      await response.body?.cancel();
      return false;
    }
    const closed = isSignUpClosed(await response.json());
    if (closed) memory.remember(SIGN_UP_KEY);
    return closed;
  };
}

/**
 * Create the check of whether the auth service admits a confirm page URL as a redirect target, with its own memory of a yes per URL.
 *
 * The question is a verification with a token no user holds and the URL as its `redirect_to`, which the service answers with a redirect; {@link isRedirectAdmitted} reads where to. A yes is remembered for {@link REDIRECT_CHECK_TTL_MS} and a no never.
 *
 * @param options - Where the auth service is, and the clock and the fetch
 * @returns A question that resolves true only when the answer redirects to the URL asked about. It rejects when the request fails or times out.
 */
export function createRedirectCheck({
  access,
  now = () => Date.now(),
  fetch: ask = (input, init) => fetch(input, init)
}: DeploymentCheckOptions): (confirmPageUrl: string) => Promise<boolean> {
  const memory = createExpiringPositive(REDIRECT_CHECK_TTL_MS, now);
  return async (confirmPageUrl) => {
    if (memory.isFresh(confirmPageUrl)) return true;
    const { url, apikey } = access();
    const question = new URL(`${url}/auth/v1/verify`);
    question.searchParams.set('token', REDIRECT_QUESTION_TOKEN);
    question.searchParams.set('type', 'magiclink');
    question.searchParams.set('redirect_to', confirmPageUrl);
    const response = await ask(question, {
      headers: { apikey },
      redirect: 'manual',
      signal: AbortSignal.timeout(AUTH_REQUEST_TIMEOUT_MS)
    });
    await response.body?.cancel();
    const admitted = isRedirectAdmitted({ requested: confirmPageUrl, location: response.headers.get('location') });
    if (admitted) memory.remember(confirmPageUrl);
    return admitted;
  };
}
