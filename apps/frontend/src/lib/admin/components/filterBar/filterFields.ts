import type { FilterField, FilterOption, ListFilters, SelectFilterField } from './FilterBar.type';

/** The most options that are listed as they are; more are searched by typing. */
export const MAX_LISTED_OPTIONS = 20;

/** What stands between the values of a field that takes several. */
const VALUE_SEPARATOR = ',';

/**
 * Whether an applied field narrows the list.
 * @param field - The field.
 * @returns `true` when its value is neither empty nor its default.
 */
export function isFieldApplied(field: FilterField): boolean {
  return !!field.value && field.value !== (field.type === 'select' ? field.defaultValue : undefined);
}

/**
 * Whether any applied field narrows the list, so that an empty list means that nothing matches rather than that there is nothing.
 * @param fields - The fields.
 * @returns `true` when at least one field narrows the list.
 */
export function isNarrowed(fields: ReadonlyArray<FilterField>): boolean {
  return fields.some(isFieldApplied);
}

/**
 * The values a field has.
 * @param field - The field.
 * @param value - What is chosen in it. @default the applied value
 * @returns The values, one at most unless the field takes several.
 */
export function valuesOf(field: SelectFilterField, value = field.value): Array<string> {
  if (!value) return [];
  return field.multiple ? splitValues(value) : [value];
}

/**
 * The values written in one text.
 * @param text - The text, as `joinValues` writes it.
 * @returns The values.
 */
export function splitValues(text: string): Array<string> {
  return text.split(VALUE_SEPARATOR);
}

/**
 * Several values as the one text a field that takes several holds.
 * @param values - The values.
 * @returns The text, empty for no values.
 */
export function joinValues(values: ReadonlyArray<string>): string {
  return values.join(VALUE_SEPARATOR);
}

/**
 * The options of a field.
 * @param field - The field.
 * @param chosen - The values of every field by name.
 */
export function optionsOf(
  field: SelectFilterField,
  chosen: Readonly<Record<string, string>>
): ReadonlyArray<FilterOption> {
  return typeof field.options === 'function' ? field.options(chosen) : field.options;
}

/**
 * The applied value of every field by its name, empty for a field without one.
 * @param fields - The fields.
 */
export function appliedValues(fields: ReadonlyArray<FilterField>): Record<string, string> {
  return Object.fromEntries(fields.map(({ name, value }) => [name, value ?? '']));
}

/**
 * The address of the list with some fields given other values, the others as they are applied.
 * @param filters - The fields and the addresses.
 * @param changes - The new values by field name; an empty one leaves the field out.
 */
export function hrefWith({ fields, kept, href }: ListFilters, changes: Readonly<Record<string, string>>): string {
  const params = new URLSearchParams(kept);
  for (const [name, value] of Object.entries({ ...appliedValues(fields), ...changes }))
    if (value) params.set(name, value);
  return href(params);
}
