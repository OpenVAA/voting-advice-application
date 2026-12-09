/**
 * @file voter-locale-prefix.spec.ts.
 *
 * The locale routing the server decides: the instance's default locale is served without a prefix, every other offered locale under its own prefix, and a request for the default locale's prefix lands on the unprefixed address through a 307.
 *
 * ## Dataset
 *
 * The base dataset, read only, as an anonymous visitor. The spec asserts only what the hooks decide (`html[lang]`, the status, the redirect hop and the settled address), never page content.
 *
 * ## Any default locale
 *
 * The expected locales come from the built `@openvaa/app-shared` settings, which merge the instance overlay when one is present, so the same spec proves the routing of an upstream build and of a build whose overlay sets another default.
 *
 * Rigidity contract (project E2E Hard Rule): every assertion is hard — no soft assertion, no try/catch around expect(), no .catch fallback.
 */

import { staticSettings } from '@openvaa/app-shared';
import { expect, test } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { buildRoute } from '../../utils/buildRoute';
import type { Page, Response } from '@playwright/test';

// The expectation is read from the settings, not from the compiled Paraglide project, so the routing is checked against what the instance asked for rather than against itself.
const BASE_LOCALE = (
  staticSettings.supportedLocales.find((locale) => locale.isDefault) ?? staticSettings.supportedLocales[0]
).code;
const OTHER_LOCALES = staticSettings.supportedLocales
  .map((locale) => locale.code)
  .filter((code) => code !== BASE_LOCALE);

/** The front page, a voter page and the Contestant App's entry, each by its unprefixed path. */
const ROUTES: ReadonlyArray<string> = ['/', buildRoute({ route: 'Privacy', locale: BASE_LOCALE }), '/contestant/login'];

/** The path of a route under a locale prefix; the front page is the bare prefix, without a trailing slash, as SvelteKit serves it. */
function prefixed(locale: string, route: string): string {
  return route === '/' ? `/${locale}` : `/${locale}${route}`;
}

/** Requests for the default locale's prefix and the address each lands on: the bare prefix, and two routes with a query. */
const PREFIXED_DEFAULT_CASES: ReadonlyArray<{ path: string; landing: string }> = ROUTES.map((route) =>
  route === '/'
    ? { path: prefixed(BASE_LOCALE, route), landing: route }
    : { path: `${prefixed(BASE_LOCALE, route)}?q=1`, landing: `${route}?q=1` }
);

async function open(page: Page, path: string): Promise<Response> {
  const response = await page.goto(path);
  expect(response, `no response for ${path}`).not.toBeNull();
  return response!;
}

async function expectLang(page: Page, locale: string, path: string): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.lang), {
      message: `${path} is not served in ${locale}`,
      timeout: TIMEOUTS.slowPage
    })
    .toBe(locale);
}

test.describe('locale routing', () => {
  test('serves the default locale without a prefix', async ({ page }) => {
    for (const route of ROUTES) {
      const response = await open(page, route);
      expect(response.status(), `${route} did not answer 200`).toBe(200);
      expect(response.request().redirectedFrom(), `${route} was redirected`).toBeNull();
      expect(new URL(page.url()).pathname, `${route} settled at another address`).toBe(route);
      await expectLang(page, BASE_LOCALE, route);
    }
  });

  test('serves every other offered locale under its prefix', async ({ page }) => {
    expect(OTHER_LOCALES.length, 'the instance offers only one locale').toBeGreaterThan(0);
    for (const locale of OTHER_LOCALES) {
      for (const route of ROUTES) {
        const path = prefixed(locale, route);
        const response = await open(page, path);
        expect(response.status(), `${path} did not answer 200`).toBe(200);
        expect(new URL(page.url()).pathname, `${path} lost its prefix`).toBe(path);
        await expectLang(page, locale, path);
      }
    }
  });

  test("lands a request for the default locale's prefix on the unprefixed URL", async ({ page }) => {
    for (const { path, landing } of PREFIXED_DEFAULT_CASES) {
      const response = await open(page, path);
      const hop = response.request().redirectedFrom();
      expect(hop, `${path} was not redirected`).not.toBeNull();
      expect((await hop!.response())?.status(), `${path} was not redirected with a 307`).toBe(307);
      const settled = new URL(page.url());
      expect(`${settled.pathname}${settled.search}`, `${path} did not land on its unprefixed address`).toBe(landing);
      await expectLang(page, BASE_LOCALE, path);
    }
  });
});
