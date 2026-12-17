import type { LocalizedText } from '@openvaa/app-shared';

/**
 * Merge the per-locale texts an admin form submitted into a stored localized value, so that saving one locale never loses another.
 *
 * - A submitted non-empty text, trimmed, sets its locale.
 * - A submitted text that is empty after trimming removes its locale.
 * - A locale that was not submitted keeps its stored text, and so does a stored locale outside `locales`.
 * - A submitted locale outside `locales` is ignored.
 *
 * Only own keys are read, and the result is a fresh plain object; neither argument is changed.
 * @param stored - The value as stored, or `null` when the column is empty.
 * @param submitted - The texts the form submitted, by locale.
 * @param locales - The locales the form edits.
 * @returns The merged value, or `null` when no locale has text.
 */
export function mergeLocalizedField(
  stored: LocalizedText | null,
  submitted: Readonly<Record<string, string>>,
  locales: ReadonlyArray<string>
): LocalizedText | null {
  const merged = new Map<string, string>(stored ? Object.entries(stored) : []);
  for (const locale of locales) {
    if (!Object.hasOwn(submitted, locale)) continue;
    const text = submitted[locale].trim();
    if (text === '') merged.delete(locale);
    else merged.set(locale, text);
  }
  return merged.size === 0 ? null : Object.fromEntries(merged);
}
