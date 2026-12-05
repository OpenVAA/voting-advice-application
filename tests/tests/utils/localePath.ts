import { defaultLocaleCode, staticSettings } from '@openvaa/app-shared';

/** The locale the app serves without a prefix: the instance's default locale. */
const BASE_LOCALE = defaultLocaleCode(staticSettings.supportedLocales);

/**
 * The address of a route in a locale. The app serves its default locale without a prefix and every other locale under `/<locale>`, and an address keeps the prefix it was opened with, so a page opened here settles at the address this returns.
 * @param locale - The locale to open the route in.
 * @param path - The route's path, from `buildRoute`, with a leading slash.
 * @returns The path, under `/<locale>` unless `locale` is the instance's default locale.
 */
export function localePath(locale: string, path: string): string {
  return locale === BASE_LOCALE ? path : `/${locale}${path}`;
}
