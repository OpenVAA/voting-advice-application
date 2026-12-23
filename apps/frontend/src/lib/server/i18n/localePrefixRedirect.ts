import { redirect } from '@sveltejs/kit';
import { localePrefixRedirectTarget } from '#lib/i18n/routing.ts';
import type { Handle } from '@sveltejs/kit/hooks';

/**
 * Redirects a request for a prefix the request's project does not serve to the same path without it: the project's default locale, which is served without a prefix, and a compiled locale the project does not offer. The query is kept, and only GET and HEAD requests are redirected (see `localePrefixRedirectTarget`).
 *
 * While the project's locales are not known nothing is redirected, because the fallback's default may not be the project's: the address is served in the locale it names.
 *
 * A path with malformed percent-encoding is not redirected: SvelteKit answers it itself, and a redirect thrown for it would become a 500.
 *
 * Runs after the locale handle, which puts the project's routing on `event.locals`. Answers 307 rather than a permanent redirect, because a project's default and offered locales change at run time and a browser must not keep a cached redirect. The redirect is thrown, so that SvelteKit adds the session cookies refreshed earlier in the request.
 */
export async function localePrefixRedirectHandle({ event, resolve }: Parameters<Handle>[0]): Promise<Response> {
  if (!event.locals.localesKnown) return resolve(event);
  const target = localePrefixRedirectTarget(event.url, event.request.method, {
    defaultLocale: event.locals.defaultLocale,
    locales: event.locals.locales
  });
  if (target === undefined || !isDecodable(event.url.pathname)) return resolve(event);
  redirect(307, target);
}

/** Whether a path's percent-encoding is well formed. */
function isDecodable(pathname: string): boolean {
  try {
    decodeURI(pathname);
    return true;
  } catch {
    return false;
  }
}
