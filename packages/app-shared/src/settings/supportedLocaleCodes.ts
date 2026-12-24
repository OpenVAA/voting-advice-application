import { staticSettings } from './staticSettings';

/**
 * Return the codes of the locales the deployment supports, in the order of `staticSettings.supportedLocales`.
 * @returns The locale codes.
 */
export function supportedLocaleCodes(): Array<string> {
  return staticSettings.supportedLocales.map(({ code }) => code);
}
