import type { PickerOption } from './Picker.type';

/**
 * Options sorted by their label in a locale's order, a number in a label counting as a number.
 * @param options - The options, which are left as they are.
 * @param locale - The locale of the labels.
 */
export function sortedOptions(options: ReadonlyArray<PickerOption>, locale: string): Array<PickerOption> {
  const collator = new Intl.Collator(locale, { numeric: true });
  return options.toSorted((a, b) => collator.compare(a.label, b.label));
}
