import type { SettingsGroup } from './settingsFields';

/**
 * The settings a connected program may change, by where they are stored: members of the app settings, and columns of the project. The database holds the rule, in `private.program_rule_settings` and `private.program_rule_project`.
 */
export const PROGRAM_SETTINGS: Readonly<Record<SettingsGroup['store'], ReadonlyArray<string>>> = {
  app: [
    'about',
    'answerEditing',
    'bookmarks',
    'elections',
    'entities',
    'entityDetails',
    'footer',
    'frontPage',
    'header',
    'info',
    'intro',
    'matching',
    'questions',
    'results',
    'video'
  ],
  project: ['locales', 'default_locale']
};

/** Whether a connected program may change every setting of a group. */
export function isChangeableByPrograms({ store, fields }: SettingsGroup): boolean {
  return fields.every(({ path }) => PROGRAM_SETTINGS[store].includes(path[0]));
}
