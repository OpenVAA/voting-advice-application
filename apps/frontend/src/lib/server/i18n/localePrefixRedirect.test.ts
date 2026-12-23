/**
 * The redirect of a prefix the request's project does not serve: its default locale's own prefix, and a compiled locale outside its offered locales. The target function itself is tested with `#lib/i18n/routing.ts`; here the handle is driven with the routing the locale handle puts on `event.locals`.
 *
 * @vitest-environment node
 */

import { isRedirect } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';
import { localePrefixRedirectHandle } from './localePrefixRedirect';
import type { Redirect, RequestEvent } from '@sveltejs/kit';

function eventFor(
  path: string,
  method = 'GET',
  routing: { defaultLocale: string; locales: ReadonlyArray<string> } = { defaultLocale: 'fi', locales: ['fi', 'en'] },
  localesKnown = true
): RequestEvent {
  return {
    url: new URL(path, 'http://localhost'),
    request: new Request(new URL(path, 'http://localhost'), { method }),
    locals: { defaultLocale: routing.defaultLocale, locales: routing.locales, localesKnown }
  } as unknown as RequestEvent;
}

/** The redirect the handle throws, or `undefined` when it resolves the request. */
async function redirectOf(
  event: RequestEvent,
  resolve = vi.fn().mockResolvedValue(new Response('ok'))
): Promise<Redirect | undefined> {
  try {
    await localePrefixRedirectHandle({ event, resolve });
  } catch (error) {
    if (!isRedirect(error)) throw error;
    expect(resolve).not.toHaveBeenCalled();
    return error;
  }
  expect(resolve).toHaveBeenCalledTimes(1);
  return undefined;
}

async function locationOf(event: RequestEvent): Promise<string | undefined> {
  const thrown = await redirectOf(event);
  if (thrown) expect(thrown.status).toBe(307);
  return thrown?.location;
}

describe('localePrefixRedirectHandle under a Finnish default offering fi and en', () => {
  it.each([
    ['GET', '/fi/about?q=1', '/about?q=1'],
    ['GET', '/fi', '/'],
    ['HEAD', '/fi/results', '/results'],
    ['GET', '/sv/x', '/x'],
    ['GET', '/da', '/']
  ])('answers %s %s with 307 to %s', async (method, path, expected) => {
    expect(await locationOf(eventFor(path, method))).toBe(expected);
  });

  it.each([
    ['GET', '/en/x'],
    ['GET', '/x'],
    ['GET', '/'],
    ['GET', '/finland'],
    ['POST', '/sv/x'],
    ['POST', '/fi/contestant/login'],
    ['GET', '/fi/%ZZ']
  ])('resolves %s %s', async (method, path) => {
    expect(await locationOf(eventFor(path, method))).toBeUndefined();
  });

  it('never answers a protocol-relative target', async () => {
    const location = await locationOf(eventFor('/fi//evil.example'));
    expect(location).toMatch(/^\/(?!\/)/);
  });
});

describe('localePrefixRedirectHandle under an English default offering every locale', () => {
  const english = { defaultLocale: 'en', locales: ['en', 'fi', 'sv'] };

  it('answers 307 to the unprefixed address without resolving the request', async () => {
    const resolve = vi.fn();
    const thrown = await redirectOf(eventFor('/en/x?y=1', 'GET', english), resolve);
    expect(thrown).toMatchObject({ status: 307, location: '/x?y=1' });
    expect(resolve).not.toHaveBeenCalled();
  });

  it('resolves a request for the fallback default while the project locales are not known', async () => {
    expect(await locationOf(eventFor('/en/results', 'GET', english, false))).toBeUndefined();
  });

  it('resolves any other request once', async () => {
    const resolved = new Response('ok');
    const resolve = vi.fn().mockResolvedValue(resolved);
    const event = eventFor('/fi/x', 'GET', english);
    const response = await localePrefixRedirectHandle({ event, resolve });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledWith(event);
    expect(response).toBe(resolved);
  });
});
