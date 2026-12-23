import { defaultLocaleCode, isLocalizedObject, staticSettings } from '@openvaa/app-shared';
import { pickLocalized } from '@openvaa/core';
import { error } from '@sveltejs/kit';
import { getLocale, locales as paraglideLocales, setLocale } from '#lib/paraglide/runtime.js';
import { currentI18nScope } from './scope';

export { clearOverrides, setOverrides } from './overrides';
export { t } from './wrapper';
export { getLocale, setLocale };

const { supportedLocales } = staticSettings;

export type ParaglideLocale = (typeof paraglideLocales)[number];

/////////////////////////////////////////////////////
// 1. Determine default locale and locale mappings
/////////////////////////////////////////////////////

export const locales: Array<ParaglideLocale> = [];

if (!supportedLocales?.length) error(500, 'Could not load supported locales from settings');

// NB. Locale *display names* are no longer sourced from settings — they live in the Paraglide message catalog (`messages/{locale}/lang.json`, keyed `lang.<code>`) and are resolved via `t()` in `initI18nContext()`. `supportedLocales` remains the source for which locales are *offered* (the `locales` array + the default).
for (const { code } of supportedLocales) {
  if (code == undefined || typeof code !== 'string' || !isParaglideLocale(code))
    error(500, `Invalid locale code in supported locales settings: ${code}`);
  locales.push(code);
}

/** The fallback default: the static `isDefault` locale, else the first offered one. It is also the build's base locale. */
const FALLBACK_DEFAULT_LOCALE = defaultLocaleCode(supportedLocales);

/**
 * The static fallback of the default locale: the `isDefault` locale of the static settings, else the first offered one.
 * @returns The locale code.
 */
export function getFallbackDefaultLocale(): string {
  return FALLBACK_DEFAULT_LOCALE;
}

/**
 * The default locale of the current i18n scope (see `./scope.ts`): the project's `projects.default_locale` once it has been applied, on a server by the hooks for each request and in the browser with {@link setDefaultLocale}, else the static fallback.
 * It is the locale `translateObject` falls back to, the data adapters' fallback for a localized column and the locale a contestant's name is required in. Read it through this function every time rather than keeping a copy.
 * @returns The locale code.
 */
export function getDefaultLocale(): string {
  return currentI18nScope()?.defaultLocale ?? FALLBACK_DEFAULT_LOCALE;
}

/**
 * Apply the project's default locale to the current i18n scope. Only a locale of the pool is applied; any other value, `null` included, restores the static fallback. On a server outside a request there is no scope and nothing is applied.
 * @param locale - The project's default locale, as read from the database.
 * @returns Whether the value is a locale of the pool.
 */
export function setDefaultLocale(locale: string | null | undefined): boolean {
  const inPool = isPoolLocale(locale);
  const scope = currentI18nScope();
  if (scope) scope.defaultLocale = inPool ? locale : undefined;
  return inPool;
}

/**
 * Whether a value is a locale of the pool, one of {@link locales}, whether or not the current project offers it; {@link isProjectLocale} tests that.
 * @param value - The value to test.
 * @returns Whether the value is a locale code of the pool.
 */
export function isPoolLocale(value: unknown): value is ParaglideLocale {
  return typeof value === 'string' && (locales as Array<string>).includes(value);
}

/**
 * The locales the current project offers (see `./scope.ts`): the list applied to the i18n scope, on a server by the hooks for each request and in the browser from the attributes on `<html>` at start-up, then by each root layout load with {@link setProjectLocales}, else every locale of the pool, {@link locales}.
 * Read it through this function every time rather than keeping a copy.
 * @returns The offered locale codes, never empty.
 */
export function getProjectLocales(): ReadonlyArray<ParaglideLocale> {
  const scoped = currentI18nScope()?.locales?.filter(isPoolLocale);
  return scoped?.length ? scoped : locales;
}

/**
 * Whether a value is a locale the current project offers, one of {@link getProjectLocales}.
 * @param value - The value to test.
 * @returns Whether the value is an offered locale code of the project.
 */
export function isProjectLocale(value: unknown): value is ParaglideLocale {
  return typeof value === 'string' && (getProjectLocales() as ReadonlyArray<string>).includes(value);
}

/**
 * Apply the project's offered locales to the current i18n scope, keeping the order given and dropping any entry outside the pool. `null`, `undefined`, an empty list or one with no locale of the pool restores the whole pool. On a server outside a request there is no scope and nothing is applied.
 * @param list - The project's offered locales, as decided by `effectiveProjectLocales`.
 * @returns Whether the list holds a locale of the pool.
 */
export function setProjectLocales(list: ReadonlyArray<string> | null | undefined): boolean {
  const offered = list?.filter(isPoolLocale) ?? [];
  const scope = currentI18nScope();
  if (scope) scope.locales = offered.length ? offered : undefined;
  return offered.length > 0;
}

/////////////////////////////////////////////////////
// 2. Utility function exports
/////////////////////////////////////////////////////

/**
 * Return the correct string for the locale using soft-matching from the supplied LocalizedString object.
 */
export function translate(strings: LocalizedString | string | undefined | null, locale?: string | null): string {
  return typeof strings === 'string' ? strings : ((translateObject(strings, locale) as string) ?? '');
}

/**
 * Return the correct property for the locale from the supplied localized object, with the tiers of `pickLocalized` from `@openvaa/core`: the target locale, a soft match of it, the default locale and the first value.
 * Only the project's offered locales, {@link getProjectLocales}, are considered in any tier, so a translation stored in a locale the project does not offer is never shown.
 * NB. Empty strings and nullish values are skipped in every tier.
 */
export function translateObject<
  TObject extends Record<string, unknown> | null | undefined,
  TValue = TObject extends Record<string, infer V> ? V : never
>(obj: TObject, targetLocale?: string | null): TValue | undefined {
  if (!isLocalizedObject(obj)) return undefined;
  return pickLocalized(obj as Record<string, TValue>, {
    locale: targetLocale ?? getLocale(),
    defaultLocale: getDefaultLocale(),
    locales: getProjectLocales()
  });
}

/**
 * Type guard for ParaglideLocale.
 */
function isParaglideLocale(locale: string): locale is ParaglideLocale {
  return paraglideLocales.includes(locale as ParaglideLocale);
}
