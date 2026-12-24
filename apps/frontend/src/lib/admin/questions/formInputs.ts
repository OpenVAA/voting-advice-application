/**
 * The input readers the Admin App's category and question forms share, in the browser and on the server.
 */

/** The longest name or short name the forms accept in one locale, the same bound as the contestant page's names. */
export const MAX_NAME_LENGTH = 200;

/** The longest description the forms accept in one locale. */
export const MAX_INFO_LENGTH = 5000;

/** The localized fields of the forms, each with the longest text it accepts in one locale. */
export const LOCALIZED_FIELD_LIMITS = {
  name: MAX_NAME_LENGTH,
  short_name: MAX_NAME_LENGTH,
  info: MAX_INFO_LENGTH
} as const;

/** A localized field of the forms. */
export type LocalizedFieldKey = keyof typeof LOCALIZED_FIELD_LIMITS;

/**
 * The posted texts of one localized field, posted as `<field>.<locale>`, in the project's locales.
 * @param form - The posted form.
 * @param field - The field.
 * @param locales - The project's locales: an input in any other locale is ignored.
 * @returns The texts by locale, trimmed; a locale not posted is absent and a non-text input is an empty text.
 */
export function localizedInputs(
  form: FormData,
  field: LocalizedFieldKey,
  locales: ReadonlyArray<string>
): Record<string, string> {
  const texts: Record<string, string> = {};
  for (const locale of locales) {
    const value = form.get(`${field}.${locale}`);
    if (value === null) continue;
    texts[locale] = typeof value === 'string' ? value.trim() : '';
  }
  return texts;
}

/**
 * Every text posted under one name.
 * @param form - The posted form.
 * @param name - The input name.
 * @returns The texts in posted order; a non-text entry is an empty text, so that it is refused.
 */
export function listInputs(form: FormData, name: string): Array<string> {
  return form.getAll(name).map((value) => (typeof value === 'string' ? value : ''));
}

/**
 * A posted text.
 * @param value - The posted entry.
 * @returns The text, or null when absent or not a text.
 */
export function textOf(value: FormDataEntryValue | null): string | null {
  return typeof value === 'string' ? value : null;
}
