import { baseLocale } from '#lib/paraglide/runtime.js';
import type { Handle } from '@sveltejs/kit/hooks';

/**
 * The unprefixed address a request for the base locale's own prefix should land on.
 *
 * Paraglide serves the base locale without a prefix, so `/<base>/…` is a second address of the same page; only that one prefix is redirected, and other locales keep theirs. The prefix is matched as a whole path segment, and only GET and HEAD requests are redirected, so a form posted to a prefixed address is served where it was sent.
 *
 * @param url - The request's URL.
 * @param method - The request's method.
 * @param baseLocale - The locale served without a prefix.
 * @param basePath - The application's base path, empty when it is served at the root.
 * @returns The path and query to redirect to, or `undefined` when the request is not redirected.
 */
export function basePrefixRedirectTarget(
  url: URL,
  method: string,
  baseLocale: string,
  basePath = ''
): string | undefined {
  if (method !== 'GET' && method !== 'HEAD') return undefined;
  const prefix = `${basePath}/${baseLocale}`;
  if (url.pathname !== prefix && !url.pathname.startsWith(`${prefix}/`)) return undefined;
  // A leading run of slashes is collapsed to one, so the target can never be a protocol-relative `//host` address.
  const rest = url.pathname.slice(prefix.length).replace(/^\/+/, '/');
  return `${basePath}${rest || '/'}${url.search}`;
}

/**
 * Redirects a request for the base locale's own prefix to the unprefixed address.
 *
 * Answers 307 rather than a permanent redirect, because the base locale is a build setting: a browser must not keep a cached redirect after the instance is rebuilt with another default.
 */
export function basePrefixRedirectHandle({ event, resolve }: Parameters<Handle>[0]): ReturnType<Handle> {
  // The app is served at the root: `kit.config.js` sets no base path.
  const target = basePrefixRedirectTarget(event.url, event.request.method, baseLocale);
  if (target === undefined) return resolve(event);
  return new Response(null, { status: 307, headers: { Location: target } });
}
