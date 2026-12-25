import { keyOf } from '../settingsFields';
import type { SettingField } from '../settingsFields';

/** The base of a setting's ids, the same on every page, so that an address can name a setting. */
export function settingId(key: string): string {
  return `setting-${key.replaceAll('.', '-')}`;
}

/**
 * The id of the element of a setting's control that takes focus: the first one of a control with several.
 * @param field - The setting.
 * @param locale - The project's default locale.
 */
export function settingControlId(field: SettingField, locale: string): string {
  const id = settingId(keyOf(field));
  switch (field.type) {
    case 'localized':
      return `${id}-${locale}`;
    case 'choiceList':
    case 'locales':
    case 'cardContents':
    case 'registration':
      return `${id}-first`;
    default:
      return id;
  }
}
