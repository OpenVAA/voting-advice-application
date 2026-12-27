import { supportedLocaleCodes } from '@openvaa/app-shared';
import { isChangeableByPrograms } from '#lib/admin/settings/programSettings.ts';
import { settingWarnings } from '#lib/admin/settings/settingsAdvice.ts';
import { defaultOf, groupOf, keyOf, SETTINGS_GROUPS } from '#lib/admin/settings/settingsFields.ts';
import { initialValues } from '#lib/admin/settings/settingsForm.ts';
import { t } from '#lib/i18n/index.ts';
import { readAppSettings, readProjectSettings, storedGroup } from './settingsPages';
import type { SettingType } from '#lib/admin/settings/settingsFields.ts';
import type { SettingValues } from '#lib/admin/settings/settingsForm.ts';
import type { SettingsWriter } from './settingsPages';

/**
 * The project's settings for a program: what there is to set, and the values of one group. They are the groups and fields of the Settings pages, so a program and a page name the same setting the same way. The words are in the request's locale.
 */

/** One setting as a program is told of it. */
export type SettingDescription = {
  /** Its name in the values of its group. */
  key: string;
  type: SettingType;
  label: string;
  hint?: string;
  /** The values it takes and what each means. */
  options?: Record<string, string>;
  /** What it means when it has no value. */
  unset?: string;
  required?: boolean;
  min?: number;
  maxLength?: number;
  /** The value of an app setting that is not stored. */
  default?: unknown;
};

/** One group of settings. */
export type SettingsGroupDescription = {
  id: string;
  title: string;
  description: string;
  /** Whether a connected program may change them. The others are changed in the Admin App alone. */
  changeable: boolean;
  settings: Array<SettingDescription>;
};

/**
 * The values of one group.
 * - `read`: `values` are the values in effect by key, and `changed` names those that are not the default. `unusable` names the stored values the app does not take, whose default is in effect. `version` is what a save of the group is made on.
 * - `unknownGroup`: there is no such group.
 */
export type SettingsReadOutcome =
  | {
      type: 'read';
      group: string;
      version: string;
      values: SettingValues;
      changed: Array<string>;
      unusable: Array<string>;
      warnings: Array<{ setting: string; message: string }>;
    }
  | { type: 'unknownGroup' }
  | { type: 'failure' };

/** Describe every group of settings. */
export function describeSettings(): Array<SettingsGroupDescription> {
  return SETTINGS_GROUPS.map((group) => ({
    id: group.id,
    title: t(group.title),
    description: t(group.intro),
    changeable: isChangeableByPrograms(group),
    settings: group.fields.map((field) => {
      const { type, label, hint, options, unset, required, min, maxLength } = field;
      return {
        key: keyOf(field),
        type,
        label: t(label),
        ...(hint && { hint: t(hint) }),
        ...(options && {
          options: Object.fromEntries(Object.entries(options).map(([value, words]) => [value, t(words)]))
        }),
        ...(unset && { unset: t(unset) }),
        ...(required && { required }),
        ...(min !== undefined && { min }),
        ...(maxLength !== undefined && { maxLength }),
        ...(group.store === 'app' && { default: defaultOf(field) ?? null })
      };
    })
  }));
}

/**
 * Read one group's settings.
 * @param writer - A writer of the project.
 * @param id - The group, one of {@link describeSettings}.
 */
export async function readSettings(writer: SettingsWriter, id: string): Promise<SettingsReadOutcome> {
  const group = groupOf(id);
  if (!group) return { type: 'unknownGroup' };
  if (group.store === 'project') {
    const project = await readProjectSettings(writer);
    if (!project) return { type: 'failure' };
    const { version, stored, unusable } = storedGroup(group, project);
    return {
      type: 'read',
      group: id,
      version,
      values: initialValues(group, stored, supportedLocaleCodes()),
      changed: [],
      unusable,
      warnings: []
    };
  }

  const app = await readAppSettings(writer);
  if (!app) return { type: 'failure' };
  const { version, stored, unusable } = storedGroup(group, app.settings);
  const keys = group.fields.map(keyOf);
  return {
    type: 'read',
    group: id,
    version,
    values: initialValues(group, stored, supportedLocaleCodes()),
    changed: keys.filter((key) => stored[key] !== undefined),
    unusable,
    warnings: settingWarnings(app.values, app.facts)
      .filter(({ field }) => keys.includes(field))
      .map(({ field, message, params }) => ({ setting: field, message: t(message, params) }))
  };
}
