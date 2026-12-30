import { settingControlId, settingId } from '#lib/admin/settings/components/index.ts';
import { groupOf } from '#lib/admin/settings/settingsFields.ts';
import { setupField } from '../projectSetup';
import type { SetupError } from '../projectSetup';

/**
 * The id of the element that takes focus for an error: the first one of a control with several.
 * @param error - The error.
 * @param defaultLocale - The default locale of the answers, whose input is first in a name.
 */
export function setupControlId({ field, code }: SetupError, defaultLocale: string): string {
  switch (field) {
    case setupField.locales:
      return settingControlId(LOCALES_FIELD, defaultLocale);
    case setupField.defaultLocale:
      return settingId('default_locale');
    case setupField.elections:
      return setupId(field);
    case setupField.arrangement:
      return `${setupId(field)}-first`;
    case setupField.contactEmail:
      return setupId(field);
    default:
      return field.startsWith('registration-') && code === 'missing'
        ? `${setupId(field)}-first`
        : `${setupId(field)}-${defaultLocale}`;
  }
}

/** The fields of the settings page that the wizard's first step shows. */
export const [LOCALES_FIELD, DEFAULT_LOCALE_FIELD] = groupOf('languages')!.fields;

/** The fields of the settings page that the wizard's privacy step shows. */
export const [CONTROLLER_NAME_FIELD, CONTACT_EMAIL_FIELD] = groupOf('privacy')!.fields;

/** The base of the ids of a field's control. */
export function setupId(field: string): string {
  return `setup-${field}`;
}
