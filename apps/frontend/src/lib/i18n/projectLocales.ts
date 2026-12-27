/**
 * A project's offered locales and its default, decided one way for every surface from what the project stores and the deployment's pool of locales.
 */

/** A project's locale columns as stored. */
export interface StoredProjectLocales {
  /** `projects.default_locale`, or `null` when none is stored. */
  defaultLocale: string | null;
  /** `projects.locales`, or `null` for every locale of the pool. */
  locales: ReadonlyArray<string> | null;
}

/** What a project offers: a non-empty list drawn from the pool, in pool order, and a default inside it. */
export interface EffectiveProjectLocales {
  /** The locale served without a prefix, one of {@link EffectiveProjectLocales.locales}. */
  defaultLocale: string;
  /** The offered locales, never empty. */
  locales: ReadonlyArray<string>;
}

/**
 * The locales a project offers, the default first and the others in their order.
 * @param project - What the project offers.
 */
export function defaultLocaleFirst({ defaultLocale, locales }: EffectiveProjectLocales): Array<string> {
  return [defaultLocale, ...locales.filter((locale) => locale !== defaultLocale)];
}

/**
 * The locales a project offers and its default.
 *
 * - A `null` stored list offers the whole pool.
 * - A stored entry outside the pool is dropped and reported in `dropped`: the database checks only the shape of a stored code (see phase 269).
 * - A list left empty offers the whole pool and is reported as `emptied`.
 * - The offered locales are in the pool's order, whatever the stored order.
 * - The default is the stored one when offered, else `fallbackDefault` when offered, else the first offered locale.
 *
 * @param stored - The project's stored columns, or `null` when the project is not known.
 * @param pool - The locales the deployment offers, in their order.
 * @param fallbackDefault - The deployment's static default locale.
 * @returns The effective value, the dropped entries and whether the stored list was emptied.
 */
export function effectiveProjectLocales(
  stored: StoredProjectLocales | null,
  pool: ReadonlyArray<string>,
  fallbackDefault: string
): { value: EffectiveProjectLocales; dropped: Array<string>; emptied: boolean } {
  const storedList = stored?.locales ?? null;
  const dropped = storedList ? storedList.filter((locale) => !pool.includes(locale)) : [];
  const kept = storedList ? pool.filter((locale) => storedList.includes(locale)) : [...pool];
  const emptied = storedList !== null && kept.length === 0;
  const locales = emptied ? [...pool] : kept;
  const storedDefault = stored?.defaultLocale;
  const defaultLocale =
    storedDefault && locales.includes(storedDefault)
      ? storedDefault
      : locales.includes(fallbackDefault)
        ? fallbackDefault
        : (locales[0] ?? fallbackDefault);
  return { value: { defaultLocale, locales }, dropped, emptied };
}
