/**
 * The redirect of the base locale's own prefix to the unprefixed address.
 *
 * `basePrefixRedirectTarget` is driven with more than one base locale, because the base is a build setting; the handle is driven with the base the runtime exports.
 *
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { baseLocale } from '#lib/paraglide/runtime.js';
import { basePrefixRedirectHandle, basePrefixRedirectTarget } from './basePrefixRedirect';
import type { RequestEvent } from '@sveltejs/kit';

function target(method: string, path: string, base: string, basePath?: string): string | undefined {
  return basePrefixRedirectTarget(new URL(path, 'http://localhost'), method, base, basePath);
}

describe('basePrefixRedirectTarget with the base locale en', () => {
  it.each([
    ['GET', '/en/intro?x=1', '/intro?x=1'],
    ['GET', '/en', '/'],
    ['GET', '/en/', '/'],
    ['HEAD', '/en/results', '/results'],
    ['GET', '/en/en/x', '/en/x']
  ])('%s %s lands on %s', (method, path, expected) => {
    expect(target(method, path, 'en')).toBe(expected);
  });

  it.each([
    ['POST', '/en/contestant/login'],
    ['GET', '/english'],
    ['GET', '/sv/intro'],
    ['GET', '/'],
    ['GET', '/intro']
  ])('%s %s is not redirected', (method, path) => {
    expect(target(method, path, 'en')).toBeUndefined();
  });

  it('never answers a protocol-relative target', () => {
    expect(target('GET', '/en//evil.example/x', 'en')).toBe('/evil.example/x');
  });
});

describe('basePrefixRedirectTarget with the base locale fi', () => {
  it.each([
    ['GET', '/fi/tulokset?a=b', '/tulokset?a=b'],
    ['GET', '/fi', '/']
  ])('%s %s lands on %s', (method, path, expected) => {
    expect(target(method, path, 'fi')).toBe(expected);
  });

  it.each([
    ['GET', '/en/intro'],
    ['GET', '/sv/'],
    ['GET', '/fin']
  ])('%s %s is not redirected', (method, path) => {
    expect(target(method, path, 'fi')).toBeUndefined();
  });
});

describe('basePrefixRedirectTarget under a basePath', () => {
  it('keeps the base path and drops the locale segment', () => {
    expect(target('GET', '/vaa/fi/x', 'fi', '/vaa')).toBe('/vaa/x');
    expect(target('GET', '/vaa/fi', 'fi', '/vaa')).toBe('/vaa/');
  });

  it('does not redirect a prefix outside the base path', () => {
    expect(target('GET', '/fi/x', 'fi', '/vaa')).toBeUndefined();
  });
});

describe('basePrefixRedirectHandle', () => {
  function eventFor(path: string, method = 'GET'): RequestEvent {
    return {
      url: new URL(path, 'http://localhost'),
      request: new Request(new URL(path, 'http://localhost'), { method })
    } as unknown as RequestEvent;
  }

  it('answers 307 to the unprefixed address without resolving the request', async () => {
    const resolve = vi.fn();
    const response = await basePrefixRedirectHandle({ event: eventFor(`/${baseLocale}/x?y=1`), resolve });
    expect(response.status).toBe(307);
    expect(response.headers.get('Location')).toBe('/x?y=1');
    expect(resolve).not.toHaveBeenCalled();
  });

  it('resolves any other request once', async () => {
    const resolved = new Response('ok');
    const resolve = vi.fn().mockResolvedValue(resolved);
    const event = eventFor('/x');
    const response = await basePrefixRedirectHandle({ event, resolve });
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledWith(event);
    expect(response).toBe(resolved);
  });
});
