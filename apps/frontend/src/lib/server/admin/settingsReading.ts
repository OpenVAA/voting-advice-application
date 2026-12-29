import { isFeatureAllowed, supportedLocaleCodes } from '@openvaa/app-shared';
import { isChangeableByPrograms } from '#lib/admin/settings/programSettings.ts';
import { settingEffects, settingWarnings } from '#lib/admin/settings/settingsAdvice.ts';
import { defaultOf, featuresOfGroup, groupOf, keyOf, SETTINGS_GROUPS } from '#lib/admin/settings/settingsFields.ts';
import { initialValues, settingChanges, valuesByKey } from '#lib/admin/settings/settingsForm.ts';
import { localeName } from '#lib/admin/utils/localeNames.ts';
import { getLocale, t } from '#lib/i18n/index.ts';
import { defaultLocaleFirst } from '#lib/i18n/projectLocales.ts';
import { formOptions, readAppSettings, readProjectSettings, readTimeOver, storedGroup } from './settingsPages';
import { storedLocalesOf } from './storedLocales';
import type { SettingsFacts } from '#lib/admin/settings/settingsAdvice.ts';
import type { SettingsGroup, SettingType } from '#lib/admin/settings/settingsFields.ts';
import type { SettingValues } from '#lib/admin/settings/settingsForm.ts';
import type { SettingReferences, SettingsWriter } from './settingsPages';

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
 * - `read`: `values` are the values in effect by key, and `changed` names those that are not the default. `unusable` names the stored values the app does not take, whose default is in effect. `warnings` says what the values contradict, and which settings have no effect under the project's plan. `version` is what a save of the group is made on.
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

/** What is said of one setting. */
type SettingNotice = Extract<SettingsReadOutcome, { type: 'read' }>['warnings'][number];

/** What a person is told before a change of one group's settings is made. */
export type SettingsAdvice = {
  /** The values of the group that would be in effect, by key. */
  after: SettingValues;
  /** What the values would contradict, and which of the group's settings have no effect under the project's plan. */
  warnings: Array<string>;
  /** What the change leads to beyond the settings themselves, for the person to agree to. */
  effects: Array<string>;
};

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
      values: initialValues(group, stored, POOL),
      changed: [],
      unusable,
      warnings: []
    };
  }

  const [app, plan] = await Promise.all([readAppSettings(writer), planWarnings(writer, group)]);
  if (!app) return { type: 'failure' };
  const { version, stored, unusable } = storedGroup(group, app.settings);
  return {
    type: 'read',
    group: id,
    version,
    values: initialValues(group, stored, POOL),
    changed: group.fields.map(keyOf).filter((key) => stored[key] !== undefined),
    unusable,
    warnings: [...contradictions(group, app.values, app.facts), ...plan]
  };
}

/**
 * Tell what a change of one group's settings would leave in effect and what the Admin App says of it before the save. Nothing is written.
 * @param writer - A writer of the project.
 * @param id - The group, one of {@link describeSettings}.
 * @param values - The changed values by key, as a save takes them: `null` returns a setting to its default, and a language left out of a text is not changed.
 * @returns The advice, or `undefined` when there is none: no such group, a value a save would refuse, or a read that failed.
 */
export async function previewSettingsAdvice(
  writer: SettingsWriter,
  id: string,
  values: SettingValues
): Promise<SettingsAdvice | undefined> {
  const group = groupOf(id);
  if (!group) return undefined;
  const [project, app, plan, timeOver] = await Promise.all([
    readProjectSettings(writer),
    group.store === 'app' ? readAppSettings(writer) : undefined,
    planWarnings(writer, group),
    group.id === 'project' ? readTimeOver(writer) : undefined
  ]);
  if (!project || app === null) return undefined;

  const { stored } = storedGroup(group, app ? app.settings : project);
  const locales = defaultLocaleFirst(storedLocalesOf(project));
  const result = settingChanges(group, stored, values, formOptions(locales, app?.facts ?? NO_REFERENCES));
  if (result.type === 'invalid') return undefined;

  const before = initialValues(group, stored, POOL);
  const after = initialValues(group, { ...stored, ...valuesByKey(result.changes) }, POOL);
  const closedBy = project.status === 'suspended' ? 'suspension' : timeOver?.voters ? 'time' : undefined;
  const warnings = [...(app ? contradictions(group, { ...app.values, ...after }, app.facts) : []), ...plan];
  return {
    after,
    warnings: warnings.map(({ message }) => message),
    effects: settingEffects(group, before, after, closedBy).map(({ message, locale }) =>
      t(message, { language: locale ? localeName(locale, getLocale()) : '' })
    )
  };
}

/** What the values contradict, told at the settings of one group. */
function contradictions(group: SettingsGroup, values: SettingValues, facts: SettingsFacts): Array<SettingNotice> {
  const keys = group.fields.map(keyOf);
  return settingWarnings(values, facts)
    .filter(({ field }) => keys.includes(field))
    .map(({ field, message, params }) => ({ setting: field, message: t(message, params) }));
}

/** The settings of a group that have no effect without a feature the project's plan leaves out. None when the plan cannot be read, which the writer logs. */
async function planWarnings(writer: SettingsWriter, group: SettingsGroup): Promise<Array<SettingNotice>> {
  if (featuresOfGroup(group).length === 0) return [];
  const allowed = await writer.getAllowedFeatures();
  if (allowed.type !== 'success') return [];
  return group.fields.flatMap((field) =>
    featuresOfGroup({ ...group, fields: [field] })
      .filter((feature) => !isFeatureAllowed(allowed.features, feature))
      .map((feature) => ({ setting: keyOf(field), message: t(`adminApp.common.notInPlan.${feature}`) }))
  );
}

/** Every locale a project can offer. */
const POOL = supportedLocaleCodes();

/** The project's own settings refer to no rows. */
const NO_REFERENCES: SettingReferences = { constituencyGroups: {}, elections: {}, questions: {} };
