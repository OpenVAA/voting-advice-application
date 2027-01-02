import { setupField } from '../projectSetup';
import type { SetupError } from '../projectSetup';

/**
 * The id of the element that takes focus for an error: the first one of a control with several.
 * @param error - The error.
 * @param defaultLocale - The default locale of the answers, whose input is first in a name.
 */
export function setupControlId({ field }: SetupError, defaultLocale: string): string {
  switch (field) {
    case setupField.locales:
    case setupField.defaultLocale:
      return setupId(setupField.locales);
    case setupField.elections:
      return setupId(field);
    case setupField.arrangement:
      return `${setupId(field)}-first`;
    default:
      return `${setupId(field)}-${defaultLocale}`;
  }
}

/** The base of the ids of a field's control. */
export function setupId(field: string): string {
  return `setup-${field}`;
}
