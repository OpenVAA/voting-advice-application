import type { CatalogText } from './catalog.type';

/** The texts a project has of its own, by locale, by key. */
export type StoredTexts = Record<string, Record<string, string>>;

/**
 * The texts of a stored customization. A value of another shape and a blank text are left out, since no app uses them.
 * @param customization - The stored `customization` object.
 */
export function storedTextsOf(customization: unknown): StoredTexts {
  const overrides = asObject(asObject(customization).translationOverrides);
  return Object.fromEntries(
    Object.entries(overrides).flatMap(([key, value]) => {
      const texts = Object.entries(asObject(value)).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== ''
      );
      return texts.length > 0 ? [[key, Object.fromEntries(texts)]] : [];
    })
  );
}

/**
 * The texts a save is made against: the project's own in each locale, null where the shipped one is used.
 * @param own - The project's own texts of the key.
 * @param locales - The locales that are saved.
 */
export function expectedTexts(
  own: Readonly<Record<string, string>> | undefined,
  locales: ReadonlyArray<string>
): Record<string, string | null> {
  return Object.fromEntries(locales.map((locale) => [locale, own?.[locale] ?? null]));
}

/**
 * What a save writes: a text that differs from the shipped one is the project's own, and one that is blank or equals the shipped one is not stored.
 * @param text - The shipped text.
 * @param expected - The texts the save is made against.
 * @param values - The new texts; a locale left out is not changed.
 * @returns The texts that change, null for one that returns to the shipped text.
 */
export function changedTexts(
  { shipped }: CatalogText,
  expected: Readonly<Record<string, string | null>>,
  values: Readonly<Record<string, string | undefined>>
): Record<string, string | null> {
  return Object.fromEntries(
    Object.keys(expected).flatMap((locale) => {
      const value = values[locale];
      if (value === undefined) return [];
      const next = value.trim() === '' || value === shipped[locale] ? null : value;
      return next === expected[locale] ? [] : [[locale, next]];
    })
  );
}

function asObject(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
