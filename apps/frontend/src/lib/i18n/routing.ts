/**
 * Locale routing against the project's own default and offered locales: which locale a path is in, where a prefix the project does not serve redirects to, and how a href is built in a locale.
 *
 * Paraglide's own URL functions answer against the compile-time base locale, so every same-origin href in the app is built here. The default locale is the project's, served without a prefix, and every other offered locale is served under its own (see phase 268).
 */

import { toLocale } from '#lib/paraglide/runtime.js';
import { getDefaultLocale, getLocale, getProjectLocales } from './init';
import type { EffectiveProjectLocales } from './projectLocales';

/** How a project routes locales: its default is served without a prefix, every other offered locale under its own. */
export type LocaleRouting = EffectiveProjectLocales;

/** The base a relative href is resolved against; it never appears in an answer. */
const RELATIVE_BASE = 'http://origin.invalid';

/**
 * The locale prefix of a path: its first segment when that is a compiled locale in any letter case, as the router strips it.
 * @param pathname - The path.
 * @returns The locale code in its canonical casing, or `undefined` when the first segment is no compiled locale.
 */
export function localePrefixOf(pathname: string): string | undefined {
  return toLocale(firstSegment(pathname));
}

/**
 * The locale a path is served in: its prefix when the project offers that locale, else the project's default.
 * @param pathname - The path.
 * @param routing - The project's routing.
 * @returns The locale code.
 */
export function localeOfPath(pathname: string, routing: LocaleRouting): string {
  const prefix = localePrefixOf(pathname);
  return prefix && routing.locales.includes(prefix) ? prefix : routing.defaultLocale;
}

/**
 * The address a request for a prefix the project does not serve should land on: the default locale's own prefix, which is a second address of the unprefixed page, or a compiled locale outside the project's offered locales. An offered prefix in another letter case lands on its canonical casing.
 *
 * The prefix is matched as a whole path segment, and only GET and HEAD requests are redirected, so a form posted to a prefixed address is served where it was sent.
 *
 * @param url - The request's URL.
 * @param method - The request's method.
 * @param routing - The project's routing.
 * @returns The path and query to redirect to, or `undefined` when the request is not redirected.
 */
export function localePrefixRedirectTarget(url: URL, method: string, routing: LocaleRouting): string | undefined {
  if (method !== 'GET' && method !== 'HEAD') return undefined;
  const { pathname, search } = url;
  const prefix = localePrefixOf(pathname);
  if (!prefix) return undefined;
  if (prefix !== routing.defaultLocale && routing.locales.includes(prefix)) {
    if (firstSegment(pathname) === prefix) return undefined;
    return `/${prefix}${stripPrefix(pathname, prefix)}${search}`;
  }
  return `${stripPrefix(pathname, prefix)}${search}`;
}

/**
 * The routing of the current i18n scope: the project's default and offered locales.
 * @returns The routing.
 */
export function currentLocaleRouting(): LocaleRouting {
  return { defaultLocale: getDefaultLocale(), locales: getProjectLocales() };
}

/**
 * A path of this site as a project served in the given languages has it, such as after its languages were changed: in the current locale when the project has it, else in its default.
 * @param pathname - The path.
 * @param routing - The project's routing.
 * @returns The path.
 */
export function servedHref(pathname: string, routing: LocaleRouting): string {
  const locale = routing.locales.includes(getLocale()) ? getLocale() : routing.defaultLocale;
  return localizeHref(pathname, { locale, routing });
}

/**
 * A href in a locale: any compiled-locale prefix is stripped, and `/<locale>` is added unless the locale is the project's default.
 *
 * A path href (starting with a single `/`) stays a path, with its query and hash. An absolute href keeps its origin when that is the page's origin and is returned unchanged otherwise, as is every absolute href where there is no page (on a server) and every href relative to the current page.
 *
 * @param href - The href to localize.
 * @param options - The locale, by default the current one, and the routing, by default {@link currentLocaleRouting}.
 * @returns The localized href.
 */
export function localizeHref(href: string, options?: { locale?: string; routing?: LocaleRouting }): string {
  const isPath = href.startsWith('/') && !href.startsWith('//');
  const url = new URL(href, RELATIVE_BASE);
  if (!isPath && (!/^[a-z][a-z\d+.-]*:/i.test(href) || url.origin !== globalThis.location?.origin)) return href;
  const locale = options?.locale ?? getLocale();
  const routing = options?.routing ?? currentLocaleRouting();
  const bare = unprefixedPath(url.pathname);
  const pathname = locale === routing.defaultLocale ? bare : `/${locale}${bare}`;
  const local = `${pathname}${url.search}${url.hash}`;
  return isPath ? local : `${url.origin}${local}`;
}

/**
 * A path in a locale that is always named: any compiled-locale prefix is stripped and `/<locale>` is added, the default locale's included. The query and hash are kept.
 *
 * It is for a path that a request with no project hands on to a project whose default is not known yet, where an unprefixed path would be read in that project's default. Every other href is built by {@link localizeHref}. A prefix the project does not serve is dropped when the path is requested, by {@link localePrefixRedirectTarget}.
 *
 * @param href - A path starting with a single `/`, with any query and hash.
 * @param locale - The locale to name.
 * @returns The prefixed path.
 */
export function prefixedHref(href: string, locale: string): string {
  const { pathname, search, hash } = new URL(href, RELATIVE_BASE);
  return `/${locale}${unprefixedPath(pathname)}${search}${hash}`;
}

/**
 * A path without its compiled-locale prefix, if it has one.
 * @param pathname - The path.
 * @returns The path without the prefix.
 */
function unprefixedPath(pathname: string): string {
  const prefix = localePrefixOf(pathname);
  return prefix ? stripPrefix(pathname, prefix) : pathname;
}

/**
 * The first segment of a path, ignoring any leading run of slashes.
 * @param pathname - The path.
 * @returns The segment, empty for the root.
 */
function firstSegment(pathname: string): string {
  return pathname.replace(/^\/+/, '').split('/')[0];
}

/**
 * A path without its locale prefix, with any leading run of slashes collapsed to one, so the result can never be a protocol-relative `//host` address.
 * @param pathname - A path whose first segment is `prefix`.
 * @param prefix - The locale prefix.
 * @returns The path without the prefix, `/` when nothing is left.
 */
function stripPrefix(pathname: string, prefix: string): string {
  const rest = pathname
    .replace(/^\/+/, '/')
    .slice(prefix.length + 1)
    .replace(/^\/+/, '/');
  return rest || '/';
}
