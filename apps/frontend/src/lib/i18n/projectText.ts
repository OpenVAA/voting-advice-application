/** The start of the keys of the project's own content, such as its privacy statement and the app's name. The shipped texts of some are templates to be filled in. */
const CONTENT_PREFIX = 'dynamic.';

/** A project's own text, and the locale it is written in. */
export type ProjectText = { text: string; locale: string };

/**
 * The project's own text that is shown for a key in a locale.
 *
 * An interface text is the project's own only in the locales it is stored in: elsewhere the shipped text in the asked locale is nearer than the project's in another. A key that starts with `dynamic.` holds the project's content, so the project's text in another locale comes before the shipped one: in the default locale, else in the first of the offered ones by code. `appNameOf` of the mailing Edge Functions keeps the same order, so that a page and a mail name the app alike.
 * @param key - The message key.
 * @param own - The project's own texts of the key, by locale.
 * @param options - The locale asked for, and the project's default and offered locales.
 * @returns The text, or `undefined` where the shipped one is shown.
 */
export function projectTextOf(
  key: string,
  own: Readonly<Record<string, string>> | undefined,
  { locale, defaultLocale, locales }: { locale: string; defaultLocale: string; locales: ReadonlyArray<string> }
): ProjectText | undefined {
  const order = key.startsWith(CONTENT_PREFIX) ? [locale, defaultLocale, ...[...locales].sort()] : [locale];
  const source = order.find((code) => own?.[code]);
  return source === undefined ? undefined : { text: own![source], locale: source };
}
