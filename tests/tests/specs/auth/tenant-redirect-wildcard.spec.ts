import { expect, test } from '@playwright/test';
import { supabasePublishableKey } from '../../utils/supabasePublishableKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import type { APIRequestContext } from '@playwright/test';

/**
 * # The auth service redirects a sign-in link to a tenant subdomain's confirm page, and nowhere else on it
 *
 * `additional_redirect_urls` in `config.toml` carries a `*.localhost` pair, the local equivalent of a deployment's tenant zone: the confirm page of any one-label subdomain of `localhost`, on the pinned port. This spec observes the RUNNING service's own answer to "would you redirect a sign-in link here?", asked the way the `account-access` Edge Function asks it: a verification with an invalid token and a `redirect_to`, which the service answers with a redirect to the requested URL when its list admits it and to its site address when it does not.
 *
 * The two admitted cases are the control of the four refusals: a service that ignores the pair fails them, and a service that admits more than the pair fails a refusal.
 *
 * The service reads the list only when the stack starts, so a stack that was not restarted after a change to the list fails here.
 *
 * API level only. No page is opened, no seeded row is read and nothing is created, so the project that runs this file has no dependency and the file has no cleanup.
 *
 * Rigidity contract: HARD assertions only (no expect.soft / try-catch / .catch around an expectation).
 */

/** The port of the `*.localhost` entries in `config.toml`. It is the auth service's configuration, whatever port the dev server runs on. */
const LISTED_PORT = 5173;

/** The origin of the auth service's `site_url`, where it sends a redirect its list does not admit. */
const SITE_ORIGIN = 'http://127.0.0.1:5173';

/** A value the service cannot verify, so that every answer is the redirect of a failed verification. */
const NOT_A_TOKEN = 'not-a-token';

/** A lower-case DNS label that starts with a letter and that no configuration can have named. */
function freshLabel(): string {
  return `t${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`;
}

/**
 * Asks the auth service to verify an invalid token with a redirect target, as an unauthenticated caller, and reads where it redirects.
 *
 * The service's answer decides whether a URL is admitted. Nothing here matches the URL against the list.
 *
 * @param request - The test's API request context.
 * @param redirectTo - The URL the service is asked to redirect to.
 * @returns The answer's `Location`, parsed.
 */
async function redirectAnswer(request: APIRequestContext, redirectTo: string): Promise<URL> {
  const key = supabasePublishableKey();
  const query = new URLSearchParams({ token: NOT_A_TOKEN, type: 'magiclink', redirect_to: redirectTo });
  const response = await request.get(`${supabaseUrl()}/auth/v1/verify?${query}`, {
    headers: { apikey: key },
    maxRedirects: 0
  });
  const location = response.headers()['location'];
  expect(location, `the service answers ${response.status()} with a Location`).toBeTruthy();
  return new URL(location);
}

/**
 * Expects the service to redirect to the requested URL: the answer has its origin and its path. The query and the fragment carry the service's error text and are not compared.
 * @param request - The test's API request context.
 * @param redirectTo - The URL the service is asked to redirect to.
 */
async function expectAdmitted(request: APIRequestContext, redirectTo: string): Promise<void> {
  const asked = new URL(redirectTo);
  const answered = await redirectAnswer(request, redirectTo);
  expect({ origin: answered.origin, pathname: answered.pathname }).toEqual({
    origin: asked.origin,
    pathname: asked.pathname
  });
}

/**
 * Expects the service to refuse the requested URL: the answer is a redirect to the site address.
 * @param request - The test's API request context.
 * @param redirectTo - The URL the service is asked to redirect to.
 */
async function expectRefused(request: APIRequestContext, redirectTo: string): Promise<void> {
  const answered = await redirectAnswer(request, redirectTo);
  expect(answered.origin, `the answer to ${redirectTo}`).toBe(SITE_ORIGIN);
}

test.describe('the tenant wildcard redirect', () => {
  test('the tenant wildcard admits a new subdomain: the unprefixed confirm page', async ({ request }) => {
    await expectAdmitted(request, `http://${freshLabel()}.localhost:${LISTED_PORT}/auth/confirm`);
  });

  test('the tenant wildcard admits a new subdomain: a locale-prefixed confirm page', async ({ request }) => {
    await expectAdmitted(request, `http://${freshLabel()}.localhost:${LISTED_PORT}/fi/auth/confirm`);
  });

  test('the tenant wildcard refuses two labels in front of localhost', async ({ request }) => {
    await expectRefused(request, `http://${freshLabel()}.${freshLabel()}.localhost:${LISTED_PORT}/auth/confirm`);
  });

  test('the tenant wildcard refuses another path on a tenant subdomain', async ({ request }) => {
    const origin = `http://${freshLabel()}.localhost:${LISTED_PORT}`;

    await expectRefused(request, `${origin}/evil`);
    await expectRefused(request, `${origin}/fi/auth/confirm/extra`);
  });

  test('the tenant wildcard refuses another port', async ({ request }) => {
    await expectRefused(request, `http://${freshLabel()}.localhost:9999/auth/confirm`);
  });

  test('the tenant wildcard refuses a host that only starts with a tenant subdomain', async ({ request }) => {
    await expectRefused(request, `http://${freshLabel()}.localhost.evil.test:${LISTED_PORT}/auth/confirm`);
  });
});
