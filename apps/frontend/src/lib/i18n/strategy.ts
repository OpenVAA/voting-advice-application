/**
 * The run-time locale strategy, `custom-project`, which Paraglide consults on the server and in the browser to decide which locale a request or a tab is in.
 *
 * Paraglide's compiled base locale is a module constant its URL functions hard-code, so it cannot be a project's default. The strategy answers instead from the project's routing: the path's prefix when the project offers that locale, else the project's default (see phase 268).
 *
 * The browser reads the routing from the attributes the server writes on `<html>`, because the tab renders, and Paraglide's first `getLocale()` runs its one-time `setLocale` with its answer, before a root layout load would run; Paraglide resolves the strategies again on every later call.
 */

import { isOfferedLocale, setDefaultLocale, setProjectLocales } from './init';
import { currentLocaleRouting, localeOfPath } from './routing';
import type { LocaleRouting } from './routing';

/** The name of the run-time strategy, listed in `PARAGLIDE_OPTIONS.strategy`. */
export const PROJECT_STRATEGY = 'custom-project' as const;

/** The `<html>` attribute carrying the project's default locale. */
export const HTML_DEFAULT_LOCALE_ATTRIBUTE = 'data-default-locale';

/** The `<html>` attribute carrying the project's offered locales, comma-separated. */
export const HTML_LOCALES_ATTRIBUTE = 'data-locales';

/** The part of an element the routing is read from. */
interface AttributeSource {
  getAttribute(name: string): string | null;
}

/**
 * The locale of a URL under the current scope's routing.
 * @param url - The URL.
 * @returns The locale code.
 */
export function projectLocaleOfUrl(url: string | URL): string {
  return localeOfPath(new URL(url).pathname, currentLocaleRouting());
}

/**
 * The routing an HTML root publishes.
 * @param root - The `<html>` element, or anything answering its attributes.
 * @returns The routing, its locales narrowed to the pool, or `undefined` when an attribute is absent, names no pool locale, or the default is not among the locales.
 */
export function readHtmlLocaleRouting(root: AttributeSource): LocaleRouting | undefined {
  const defaultLocale = root.getAttribute(HTML_DEFAULT_LOCALE_ATTRIBUTE);
  const locales = (root.getAttribute(HTML_LOCALES_ATTRIBUTE) ?? '').split(',').filter(isOfferedLocale);
  if (!isOfferedLocale(defaultLocale) || !locales.includes(defaultLocale)) return undefined;
  return { defaultLocale, locales };
}

/**
 * Apply the routing an HTML root publishes to the tab's i18n scope.
 * @param root - The `<html>` element, or anything answering its attributes.
 * @returns Whether a routing was applied; when not, the scope is left as it was.
 */
export function seedBrowserLocaleRouting(root: AttributeSource): boolean {
  const routing = readHtmlLocaleRouting(root);
  if (!routing) return false;
  setDefaultLocale(routing.defaultLocale);
  setProjectLocales(routing.locales);
  return true;
}
