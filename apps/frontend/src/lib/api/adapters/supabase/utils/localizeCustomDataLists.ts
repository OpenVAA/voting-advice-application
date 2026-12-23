import { pickLocalized } from '@openvaa/core';
import type { PickLocalizedOptions } from '@openvaa/core';

/**
 * The question `custom_data` keys stored as a list for each locale, which `merge_question_custom_data_locale` writes one locale of.
 */
export const LOCALIZED_LIST_KEYS = ['arguments', 'infoSections', 'terms'] as const;

/**
 * Resolve the locale-keyed lists of a question's custom data to the list of one locale, with the same fallback as every other localized value: the requested locale, a matching one, the default locale, then the first locale stored.
 *
 * A key stored as a plain list, written before the lists were kept per locale, is kept as it is for every locale. A key whose stored value is neither a list nor an object keyed by locale, or whose resolved entry is not a list, is left out, so a malformed value fails only itself.
 * @param customData - The question's `custom_data`. It is not mutated.
 * @param options - The requested and the default locale, and the locales a list may be picked in.
 * @returns The custom data with each of {@link LOCALIZED_LIST_KEYS} it holds resolved to a list.
 */
export function localizeCustomDataLists(
  customData: Record<string, unknown>,
  options: Required<PickLocalizedOptions>
): Record<string, unknown> {
  const result = { ...customData };
  for (const key of LOCALIZED_LIST_KEYS) {
    if (!(key in result)) continue;
    const stored = result[key];
    if (Array.isArray(stored)) continue;
    const list =
      stored != null && typeof stored === 'object' && !Array.isArray(stored)
        ? pickLocalized(stored as Record<string, unknown>, options)
        : undefined;
    if (Array.isArray(list)) result[key] = list;
    else delete result[key];
  }
  return result;
}
