import type { StoredLocalizedImage } from '../schemas/storedImage.schema';

/**
 * Any stored image with per-locale replacements: its default files plus an optional `byLocale` record. Structural, so the partner logo, the localized poster and every later image with per-locale files fit.
 */
export type LocaleImageSource = StoredLocalizedImage & { byLocale?: Record<string, StoredLocalizedImage> };

/**
 * Pick the image files one locale shows.
 *
 * The locale's `byLocale` entry, when there is one, replaces the light and dark files and their size and focal point together; otherwise the default image's `path`, `pathDark`, `width`, `height` and `focalPoint` are returned, leaving out the absent ones. The alt text is resolved separately, from the image's own localized `alt`.
 * @param image - The stored image with optional per-locale replacements.
 * @param locale - The locale to pick for.
 * @returns The files, size and focal point for the locale. Never the alt or the `byLocale` record.
 */
export function pickLocaleImage(image: LocaleImageSource, locale: string): StoredLocalizedImage {
  const entry = image.byLocale?.[locale];
  if (entry) return entry;
  const { path, pathDark, width, height, focalPoint } = image;
  const picked: StoredLocalizedImage = { path };
  if (pathDark !== undefined) picked.pathDark = pathDark;
  if (width !== undefined) picked.width = width;
  if (height !== undefined) picked.height = height;
  if (focalPoint !== undefined) picked.focalPoint = focalPoint;
  return picked;
}
