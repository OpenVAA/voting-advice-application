import { toSearchKey } from '#lib/utils/text/toSearchKey.ts';
import type { PickerOption } from './Picker.type';

/**
 * Options prepared for searching, so that a long list is normalised once and not on every key press.
 *
 * @param options - The options to search.
 * @returns A function that gives the options whose label and description together hold every word of a query, in their own order; an empty query gives them all.
 */
export function createOptionSearch(
  options: ReadonlyArray<PickerOption>
): (query: string) => ReadonlyArray<PickerOption> {
  const keys = options.map(({ label, description }) => toSearchKey(`${label} ${description ?? ''}`));
  return (query) => {
    const words = toSearchKey(query).split(/\s+/).filter(Boolean);
    if (!words.length) return options;
    return options.filter((_, index) => words.every((word) => keys[index].includes(word)));
  };
}
