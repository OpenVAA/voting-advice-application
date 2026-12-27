import { supportedLocaleCodes } from '@openvaa/app-shared';
import { getFallbackDefaultLocale } from '#lib/i18n/index.ts';
import { effectiveProjectLocales } from '#lib/i18n/projectLocales.ts';
import type { EffectiveProjectLocales } from '#lib/i18n/projectLocales.ts';

/**
 * The languages a project is served in with the given columns.
 * @param columns - The project's stored columns, whichever project the request is for.
 */
export function storedLocalesOf(columns: {
  default_locale: string;
  locales: Array<string> | null;
}): EffectiveProjectLocales {
  return effectiveProjectLocales(
    { defaultLocale: columns.default_locale, locales: columns.locales },
    supportedLocaleCodes(),
    getFallbackDefaultLocale()
  ).value;
}
