import { isPlainObject } from './utils/isPlainObject';

/**
 * Read a pair of numeric bounds out of a question's `custom_data`. A bound is returned only when its key holds a JSON number: other values are dropped rather than coerced, and an absent key is omitted rather than set to `undefined`.
 * @param customData - The question's `custom_data`, of any shape.
 * @param keys - The keys of the lower and upper bound. A bound whose key is left out is not read. @defaultValue `{ min: 'min', max: 'max' }`, a number question's value range
 * @returns The bounds that are numbers, as `min` and `max`.
 * @example `getCustomDataBounds({ maxSelections: 3 }, { min: 'minSelections', max: 'maxSelections' })` returns `{ max: 3 }`.
 */
export function getCustomDataBounds(
  customData: unknown,
  keys: { min?: string; max?: string } = { min: 'min', max: 'max' }
): { min?: number; max?: number } {
  if (!isPlainObject(customData)) return {};
  const min = keys.min === undefined ? undefined : customData[keys.min];
  const max = keys.max === undefined ? undefined : customData[keys.max];
  return {
    ...(typeof min === 'number' ? { min } : {}),
    ...(typeof max === 'number' ? { max } : {})
  };
}
