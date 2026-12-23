import type { StaticSettings } from './staticSettings.type';

/**
 * Return the code of the default locale: the locale marked `isDefault`, otherwise the first one. `StaticSettingsSchema` allows at most one marked locale and requires at least one locale.
 * @param supportedLocales - The locales a deployment offers, `staticSettings.supportedLocales`.
 * @returns The default locale's code.
 * @throws When `supportedLocales` is empty.
 */
export function defaultLocaleCode(
  supportedLocales: ReadonlyArray<Pick<StaticSettings['supportedLocales'][number], 'code' | 'isDefault'>>
): string {
  const locale = supportedLocales.find(({ isDefault }) => isDefault) ?? supportedLocales[0];
  if (!locale) throw new Error('supportedLocales is empty, so there is no default locale.');
  return locale.code;
}
