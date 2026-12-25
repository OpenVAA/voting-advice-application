import { isPlainObject } from '@openvaa/app-shared';

/**
 * The value helpers the import's merge, comparison and policy share.
 */

/** An item of either kind, read key by key. */
export type ImportItem = Record<string, unknown>;

/**
 * Whether a value says nothing: absent, `null`, an empty text, an empty list or an empty object.
 * @param value - Any value.
 */
export function isEmptyValue(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return true;
  if (Array.isArray(value)) return value.length === 0;
  return isPlainObject(value) && Object.keys(value).length === 0;
}
