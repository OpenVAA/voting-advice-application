import { matchLocale } from './matchLocale';

/**
 * The locales {@link pickLocalizedKey} and {@link pickLocalized} resolve a localized record in.
 */
export interface PickLocalizedOptions {
  /** The requested locale. */
  locale: string;
  /** The project's default locale, used when neither the requested locale nor a soft match of it holds a value. */
  defaultLocale: string;
  /**
   * The locales a value may be picked in. A key that is neither one of them nor of the same language family as one of
   * them ({@link matchLocale}, so `fi-FI` for an offered `fi`) is never picked, in any tier. Absent: every key.
   */
  locales?: ReadonlyArray<string>;
}

/**
 * Pick the key of a localized record for a locale, e.g. to know which language the picked value is in.
 *
 * The tiers, in order:
 *
 *   1. the requested locale;
 *   2. a soft match of it with {@link matchLocale}, so `fi` finds `fi-FI` and `es-CO` finds `es`;
 *   3. the default locale;
 *   4. the first key holding a value.
 *
 * A key whose value is `null`, `undefined` or the empty string holds no value and is skipped in every tier.
 * @param record - The values by locale.
 * @param options - The requested and the default locale.
 * @returns The picked key, or `undefined` when no key holds a value.
 */
export function pickLocalizedKey(
  record: Readonly<Record<string, unknown>>,
  { locale, defaultLocale }: PickLocalizedOptions
): string | undefined {
  const keys = Object.keys(record).filter((key) => hasValue(record[key]));
  return (
    (keys.includes(locale) ? locale : undefined) ??
    matchLocale(locale, keys) ??
    (keys.includes(defaultLocale) ? defaultLocale : undefined) ??
    keys[0]
  );
}

/**
 * Pick the value of a localized record for a locale: the one at the key {@link pickLocalizedKey} picks.
 * @param record - The values by locale.
 * @param options - The requested and the default locale.
 * @returns The picked value, or `undefined` when no key holds a value.
 */
export function pickLocalized<TValue>(
  record: Readonly<Record<string, TValue | null | undefined>>,
  { locale, defaultLocale, locales }: PickLocalizedOptions
): TValue | undefined {
  const offered = locales ? [...locales] : undefined;
  const keys = Object.keys(record).filter(
    (key) => hasValue(record[key]) && (!offered || matchLocale(key, offered) !== undefined)
  );
  if (!keys.length) return undefined;
  const key =
    (keys.includes(locale) ? locale : undefined) ??
    matchLocale(locale, keys) ??
    (keys.includes(defaultLocale) ? defaultLocale : undefined) ??
    keys[0];
  return record[key] ?? undefined;
}

function hasValue(value: unknown): boolean {
  return value != null && value !== '';
}
