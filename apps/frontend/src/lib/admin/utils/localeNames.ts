import { staticSettings } from '@openvaa/app-shared';

/** One `Intl.DisplayNames` per UI locale, or `null` for a UI locale it cannot be made for. */
const displayNames = new Map<string, Intl.DisplayNames | null>();

/** The language-name formatter of the UI locale, made once. */
function displayNamesOf(uiLocale: string): Intl.DisplayNames | null {
  if (!displayNames.has(uiLocale)) {
    let names: Intl.DisplayNames | null;
    try {
      names = new Intl.DisplayNames([uiLocale], { type: 'language', fallback: 'code' });
    } catch {
      names = null;
    }
    displayNames.set(uiLocale, names);
  }
  return displayNames.get(uiLocale) ?? null;
}

/**
 * The name of a language in the UI locale, such as `Finnish` for `fi` in `en` and `suomi` in `fi`. The name is not capitalised: the UI locale's own convention applies.
 * @param code - The language's locale code.
 * @param uiLocale - The locale the name is written in.
 * @returns The name from `Intl.DisplayNames`; when it cannot name the code, the name of the supported locale with that code; else the code.
 */
export function localeName(code: string, uiLocale: string): string {
  let name: string | undefined;
  try {
    name = displayNamesOf(uiLocale)?.of(code);
  } catch {
    name = undefined;
  }
  if (name && name !== code) return name;
  return staticSettings.supportedLocales.find((locale) => locale.code === code)?.name || code;
}

/**
 * The names of languages in the UI locale, as `localeName` gives them.
 * @param codes - The languages' locale codes.
 * @param uiLocale - The locale the names are written in.
 * @returns Each code mapped to its name.
 */
export function localeNames(codes: ReadonlyArray<string>, uiLocale: string): Record<string, string> {
  return Object.fromEntries(codes.map((code) => [code, localeName(code, uiLocale)]));
}
