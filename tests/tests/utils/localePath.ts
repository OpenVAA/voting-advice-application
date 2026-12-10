/**
 * The URL prefix of a locale: the base locale, `en`, is served with no prefix and any other locale under `/<locale>`. The route builder leaves the locale out of the path, so an address is this prefix followed by the built route.
 *
 * @param locale - A locale the application supports.
 * @returns `''` for `en`, `/<locale>` for any other locale.
 */
export function localePath(locale: string): string {
  return locale === 'en' ? '' : `/${locale}`;
}
