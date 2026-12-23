import { setDefaultLocale, setProjectLocales } from '#lib/i18n/init.ts';
import { runInI18nScope } from './requestScope';

/**
 * Run a callback inside an i18n scope holding a project's default and offered locales, as a request to that project is served.
 * @param defaultLocale - The project's default locale.
 * @param locales - The locales the project offers, or `null` for a project that names no list.
 * @param callback - What to run in the scope.
 * @returns The callback's result.
 */
export function inProject<TResult>(
  defaultLocale: string,
  locales: Array<string> | null,
  callback: () => TResult
): TResult {
  return runInI18nScope({ overrides: {} }, () => {
    setDefaultLocale(defaultLocale);
    setProjectLocales(locales);
    return callback();
  });
}
