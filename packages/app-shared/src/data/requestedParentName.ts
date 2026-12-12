import { isPlainObject } from './utils/isPlainObject';
import type { CustomData } from './customData.type';

/** The key of a nomination's custom data that holds the name of a parent its editor asked for. */
const REQUESTED_PARENT_KEY: keyof CustomData['Nomination'] = 'requestedParentOrganization';

/**
 * The name of the parent organization or alliance a nomination's editor asked for, because the application does not list it.
 * @param customData - The nomination's custom data, as read from anywhere.
 * @returns The name, trimmed, or an empty string when the custom data is not a plain object or holds no such name.
 */
export function requestedParentName(customData: unknown): string {
  if (!isPlainObject(customData)) return '';
  const value = customData[REQUESTED_PARENT_KEY];
  return typeof value === 'string' ? value.trim() : '';
}
