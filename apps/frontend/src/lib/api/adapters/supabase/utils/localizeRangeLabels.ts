import { isPlainObject } from '@openvaa/app-shared';
import { pickLocalized } from '@openvaa/core';
import type { RankingRangeLabels } from '@openvaa/app-shared';
import type { PickLocalizedOptions } from '@openvaa/core';

/**
 * The two ends of a ranking question's ranked list that `custom_data.rangeLabels` may label.
 */
const RANGE_LABEL_ENDS = ['top', 'bottom'] as const;

/**
 * Resolve the `rangeLabels` of a ranking question's custom data to the strings of one locale, with the same fallback as every other localized value: the requested locale, a matching one, the default locale, then the first locale stored.
 *
 * Each of `top` and `bottom` may be stored as an object keyed by locale or as a plain string. A label whose resolved value is not a string, or is blank, is left out, and `rangeLabels` itself is left out when neither label remains or when it is not an object, so a malformed value fails only itself.
 * @param customData - The question's `custom_data`. It is not mutated.
 * @param options - The requested and the default locale, and the locales a label may be picked in.
 * @returns The custom data with `rangeLabels`, when it holds it, resolved to `RankingRangeLabels`.
 */
export function localizeRangeLabels(
  customData: Record<string, unknown>,
  options: Required<PickLocalizedOptions>
): Record<string, unknown> {
  if (!('rangeLabels' in customData)) return customData;
  const { rangeLabels: stored, ...result } = customData;
  if (!isPlainObject(stored)) return result;
  const labels: RankingRangeLabels = {};
  for (const end of RANGE_LABEL_ENDS) {
    const value = stored[end];
    const label = isPlainObject(value) ? pickLocalized(value, options) : value;
    if (typeof label === 'string' && label.trim() !== '') labels[end] = label;
  }
  return Object.keys(labels).length ? { ...result, rangeLabels: labels } : result;
}
