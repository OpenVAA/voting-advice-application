import { isAiDraft, isPlainObject } from '@openvaa/app-shared';
import { pickLocalized } from '@openvaa/core';
import type { PickLocalizedOptions } from '@openvaa/core';

/**
 * The question `custom_data` keys that may be stored keyed by locale, each with the guard its value in one locale passes. `merge_question_custom_data_locale` writes one locale of the lists.
 */
const LOCALIZED_KEYS = {
  arguments: Array.isArray,
  infoSections: Array.isArray,
  terms: Array.isArray,
  fillingInfo: isString
} as const;

/** The lists a language model may write. An item of them that is an unapproved draft is not published. */
const AI_WRITTEN_KEYS: ReadonlyArray<string> = ['arguments', 'infoSections', 'terms'];

/**
 * Resolve the locale-keyed lists and texts of a question's custom data to the value of one locale, with the same fallback as every other localized value: the requested locale, a matching one, the default locale, then the first locale stored. A key stored without locales, as a plain list or a plain string, is kept as it is for every locale. A key whose stored or resolved value is not of its type is left out, so a malformed value fails only itself.
 * @param customData - The question's `custom_data`. It is not mutated.
 * @param options - The requested and the default locale, and the locales a value may be picked in.
 * @returns The custom data with each of `arguments`, `infoSections` and `terms` it holds resolved to a list, and `fillingInfo` to a string.
 */
export function localizeCustomDataLists(
  customData: Record<string, unknown>,
  options: Required<PickLocalizedOptions>
): Record<string, unknown> {
  const result = { ...customData };
  for (const [key, isValid] of Object.entries(LOCALIZED_KEYS)) {
    if (!(key in result)) continue;
    const stored = result[key];
    const value = isValid(stored) ? stored : isPlainObject(stored) ? pickLocalized(stored, options) : undefined;
    if (!isValid(value)) delete result[key];
    else if (AI_WRITTEN_KEYS.includes(key) && Array.isArray(value))
      result[key] = value.filter((item) => !isAiDraft(item));
    else result[key] = value;
  }
  return result;
}

/** Whether a value is a string. */
function isString(value: unknown): value is string {
  return typeof value === 'string';
}
