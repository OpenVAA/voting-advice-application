import type { FilterField } from './FilterBar.type';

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
