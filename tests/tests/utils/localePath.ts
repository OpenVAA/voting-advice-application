/**
 * The address of a route in a locale. The locale is always named in the path, since no route holds a locale segment: the app serves its default locale without a prefix and redirects a document request for the default locale's prefixed address there, so `/en/...` serves English whichever locale is the default.
 * @param locale - The locale to name.
 * @param path - The route's path, from `buildRoute`, with a leading slash.
 * @returns The path under `/<locale>`.
 */
export function localePath(locale: string, path: string): string {
  return `/${locale}${path}`;
}
