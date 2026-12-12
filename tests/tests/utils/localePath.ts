import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defaultLocaleCode } from '../../../packages/app-shared/src/settings/defaultLocaleCode.ts';
import { staticSettings } from '../../../packages/app-shared/src/settings/staticSettings.ts';

/**
 * The instance overlay's file. Read here rather than through the `@openvaa/app-shared` build, because the deployed smoke reaches this module and runs without a built workspace.
 */
const INSTANCE_SETTINGS = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'instance',
  'staticSettings.json'
);

/**
 * The locales the instance offers: the overlay's `supportedLocales` when it sets them, since the build replaces arrays whole, and the upstream ones otherwise.
 */
function supportedLocales(): Parameters<typeof defaultLocaleCode>[0] {
  if (!fs.existsSync(INSTANCE_SETTINGS)) return staticSettings.supportedLocales;
  const overlay = JSON.parse(fs.readFileSync(INSTANCE_SETTINGS, 'utf8')) as { supportedLocales?: unknown };
  return Array.isArray(overlay.supportedLocales) ? overlay.supportedLocales : staticSettings.supportedLocales;
}

/** The locale the app serves without a prefix: the instance's default locale. */
const BASE_LOCALE = defaultLocaleCode(supportedLocales());

/**
 * The address of a route in a locale. The app serves its default locale without a prefix and every other locale under `/<locale>`, and an address keeps the prefix it was opened with, so a page opened here settles at the address this returns. The route builder leaves the locale out of the path, so called without a path this returns the prefix alone, to be followed by the built route.
 * @param locale - The locale to open the route in.
 * @param path - The route's path, from `buildRoute`, with a leading slash. Defaults to `''`.
 * @returns The path, under `/<locale>` unless `locale` is the instance's default locale.
 */
export function localePath(locale: string, path = ''): string {
  return locale === BASE_LOCALE ? path : `/${locale}${path}`;
}
