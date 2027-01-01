/**
 * What the settings pages do on the server: read the groups and one group's form, and save it. Each function takes the admin writer of the request, whose project is the adapter's.
 *
 * `saveSettings` answers `{ type: 'saved' }`, with the languages a save of them left the project with in `routing`, `fail(422, { type: 'invalid', errors })`, `fail(409, { type: 'changed', version })` when a setting of the group was saved by somebody else since the form was loaded, `fail(422, { type: 'contestant-limit' })` when the save would make more contestants count than the project may have, 400 for a form of another shape, 403 or 500.
 */

import { getPath, supportedLocaleCodes } from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { settingWarnings } from '#lib/admin/settings/settingsAdvice.ts';
import { APP_SETTING_FIELDS, groupOf, keyOf, SETTINGS_GROUPS } from '#lib/admin/settings/settingsFields.ts';
import {
  effectiveValue,
  isUsable,
  settingChanges,
  storedMembersOf,
  valuesByKey
} from '#lib/admin/settings/settingsForm.ts';
import { t } from '#lib/i18n/index.ts';
import { adminRpcFailure, badInput, internalError } from './actionFailures';
import { storedLocalesOf } from './storedLocales';
import type { LocalizedString } from '@openvaa/app-shared';
import type { SettingsFacts, SettingWarning } from '#lib/admin/settings/settingsAdvice.ts';
import type { SettingsGroup } from '#lib/admin/settings/settingsFields.ts';
import type { SettingsFormOptions, SettingValues, StoredMember } from '#lib/admin/settings/settingsForm.ts';
import type { createAdminWriter, ProjectSettings } from '#lib/api/adminWriter.ts';
import type { PageAccess } from './collectionPages';

/** The writer's methods over settings. */
export type SettingsWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  | 'getStoredSettings'
  | 'getProjectSettings'
  | 'getNominatedTypes'
  | 'saveAppSettings'
  | 'saveProjectSettings'
  | 'saveSettingsTogether'
  | 'listCollectionRows'
  | 'listQuestionsAndCategories'
  | 'getEnabledFeatures'
  | 'getAllowedFeatures'
  | 'getPrimaryHost'
  | 'getProjectEntitlements'
  | 'projectId'
>;

/** One group in the list of settings: how many of its settings the project has changed, and what contradicts there. */
export type SettingsGroupSummary = { id: string; changed: number; warnings: Array<SettingWarning> };

/** What only an administrator of the project's account changes. A null is a value that could not be read. */
export type AccountSettings = {
  status: ProjectSettings['status'];
  features: ReadonlyArray<string> | null;
  host: string | null;
};

/** Whether the days the plan gives each app have run out, which closes the Voter App to voters and locks the Contestant App, whatever the settings say. */
export type TimeOver = { voters: boolean; contestants: boolean };

/** The rows a setting can refer to, by id. */
export type SettingReferences = {
  constituencyGroups: Record<string, LocalizedString | null>;
  elections: Record<string, LocalizedString | null>;
  questions: Record<string, LocalizedString | null>;
};

/** What a group's page is given. */
export type SettingsGroupData = {
  id: string;
  /** The stored members the form is filled from, as JSON, which a save carries back. */
  version: string;
  /** The effective values of every app setting, for the contradictions with other pages' settings. */
  values: SettingValues;
  facts: SettingsFacts & SettingReferences;
  /** The stored values that the app does not take, by key. */
  unusable: Array<string>;
  account: AccountSettings | null;
  /** Read for the groups that open and close the apps; neither for the others. */
  timeOver: TimeOver;
};

/** What the page of all settings is given. */
export type SettingsPageData = {
  /** The groups the user may edit, each with its stored members as JSON, which a save carries back, and the keys of the stored values the app does not take. */
  groups: Array<{ id: string; version: string; unusable: Array<string> }>;
  /** The effective values of every app setting. */
  values: SettingValues;
  facts: SettingsFacts & SettingReferences;
  /** Null for a user who may not edit the project's own settings. */
  account: AccountSettings | null;
  timeOver: TimeOver;
};

/** One group's part of a save of several. */
export type SettingsGroupEdit = { group: string; values: SettingValues; expected: ReadonlyArray<StoredMember> };

const LOG_PREFIX = '[Admin App settings]';

/** Every locale a project can offer. */
const POOL = supportedLocaleCodes();

/**
 * Load the list of groups the user may edit.
 * @param writer - The admin's writer.
 * @param access - See {@link PageAccess}.
 * @returns The groups, or null when nothing was read.
 * @throws A 403 for a user who may edit none, a 500 for a failed read.
 */
export async function loadSettings(
  writer: SettingsWriter,
  access: PageAccess
): Promise<Array<SettingsGroupSummary> | null> {
  if (!access.admitted) return null;
  const groups = SETTINGS_GROUPS.filter((group) => mayEdit(group, access));
  if (groups.length === 0) error(403, t('error.403'));
  const { settings, values, facts } = (await readAppSettings(writer)) ?? error(500, t('error.500'));
  const warnings = settingWarnings(values, facts);
  return groups.map((group) => {
    const { stored, unusable } = group.store === 'app' ? storedGroup(group, settings) : { stored: {}, unusable: [] };
    const keys = group.fields.map(keyOf);
    return {
      id: group.id,
      changed: Object.values(stored).filter((value) => value !== undefined).length,
      warnings: [
        ...unusable.map((field): SettingWarning => ({ field, message: 'adminApp.settings.warnings.unusable' })),
        ...warnings.filter(({ field }) => keys.includes(field))
      ]
    };
  });
}

/**
 * Load one group's form.
 * @param writer - The admin's writer.
 * @param access - See {@link PageAccess}.
 * @param id - The group the address names.
 * @returns The form's data, or null when nothing was read.
 * @throws A 404 for a group that does not exist, a 403 without its permission, a 500 for a failed read.
 */
export async function loadSettingsGroup(
  writer: SettingsWriter,
  access: PageAccess,
  id: string
): Promise<SettingsGroupData | null> {
  const group = groupOf(id);
  if (!group) error(404, t('error.404'));
  if (!access.admitted) return null;
  if (!mayEdit(group, access)) error(403, t('error.403'));
  const [app, project, timeOver] = await Promise.all([
    readAppSettings(writer),
    group.store === 'project' ? readProjectSettings(writer) : undefined,
    group.id === 'project' || group.id === 'access' ? readTimeOver(writer) : NO_TIME_OVER
  ]);
  if (!app || project === null) error(500, t('error.500'));
  const { version, unusable } = storedGroup(group, project ?? app.settings);
  return {
    id,
    version,
    values: app.values,
    facts: app.facts,
    unusable,
    account: project && group.id === 'project' ? await readAccountSettings(writer, project) : null,
    timeOver
  };
}

/**
 * Load every group the user may edit, for the page that shows them together.
 * @param writer - The admin's writer.
 * @param access - See {@link PageAccess}.
 * @returns The page's data, or null when nothing was read.
 * @throws A 403 for a user who may edit none, a 500 for a failed read.
 */
export async function loadAllSettings(writer: SettingsWriter, access: PageAccess): Promise<SettingsPageData | null> {
  if (!access.admitted) return null;
  const groups = SETTINGS_GROUPS.filter((group) => mayEdit(group, access));
  if (groups.length === 0) error(403, t('error.403'));
  const ofProject = groups.some(({ store }) => store === 'project');
  const [app, project, timeOver] = await Promise.all([
    readAppSettings(writer),
    ofProject ? readProjectSettings(writer) : undefined,
    readTimeOver(writer)
  ]);
  if (!app || project === null) error(500, t('error.500'));
  return {
    groups: groups.map((group) => {
      const { version, unusable } = storedGroup(group, group.store === 'project' ? project : app.settings);
      return { id: group.id, version, unusable };
    }),
    values: app.values,
    facts: app.facts,
    account: project ? await readAccountSettings(writer, project) : null,
    timeOver
  };
}

/**
 * Save several groups together, all or none: only the settings each changed, against the values it was loaded with.
 *
 * Answers as `saveSettings` does, but for `fail(409, { type: 'changed', versions })`, which holds the stored members of every group of the save, as JSON, by group.
 * @param writer - The admin's writer.
 * @param edits - The groups, each once.
 * @param locales - The project's locales, the default first.
 */
export async function saveSettingsGroups(
  writer: SettingsWriter,
  edits: ReadonlyArray<SettingsGroupEdit>,
  locales: ReadonlyArray<string>
) {
  const parts = edits.map((edit) => ({ ...edit, group: groupOf(edit.group) }));
  if (
    parts.length === 0 ||
    new Set(edits.map(({ group }) => group)).size !== edits.length ||
    !parts.every(({ group, expected }) => group && namesFieldsOf(group, expected))
  )
    return badInput();
  const read = await readReferences(writer);
  if (!read) return internalError(LOG_PREFIX, 'readReferences');

  const options = formOptions(locales, read.references);
  const results = parts.map(({ group, values, expected }) => ({
    group: group!,
    expected,
    result: settingChanges(group!, valuesByKey(expected), values, options)
  }));
  const errors = results.flatMap(({ result }) => (result.type === 'invalid' ? result.errors : []));
  if (errors.length > 0) return fail(422, { type: 'invalid' as const, errors });

  const changed = results.flatMap(({ group, expected, result }) =>
    result.type !== 'invalid' && result.changes.length > 0 ? [{ group, expected, changes: result.changes }] : []
  );
  if (changed.length === 0) return { type: 'saved' as const };
  const ofApp = changed.filter(({ group }) => group.store === 'app');
  const ofProject = changed.filter(({ group }) => group.store === 'project');
  const projectExpected = valuesByKey(ofProject.flatMap(({ expected }) => expected));
  const projectChanges = valuesByKey(ofProject.flatMap(({ changes }) => changes));

  const outcome = await writer.saveSettingsTogether(
    ofApp.length > 0
      ? {
          expected: ofApp.flatMap(({ expected }) => [...expected]),
          changes: ofApp.flatMap(({ changes }) => changes)
        }
      : null,
    ofProject.length > 0 ? { expected: projectExpected, changes: projectChanges } : null
  );
  switch (outcome.type) {
    case 'saved':
      return changed.some(({ group }) => group.id === 'languages')
        ? {
            type: 'saved' as const,
            routing: storedLocalesOf({ ...projectExpected, ...projectChanges } as Pick<
              ProjectSettings,
              'default_locale' | 'locales'
            >)
          }
        : { type: 'saved' as const };
    case 'changed': {
      const current = await Promise.all(results.map(({ group }) => readMembers(writer, group)));
      if (current.some((members) => !members)) return internalError(LOG_PREFIX, 'readMembers');
      return fail(409, {
        type: 'changed' as const,
        versions: Object.fromEntries(results.map(({ group }, index) => [group.id, JSON.stringify(current[index])]))
      });
    }
    case 'contestant-limit':
      return fail(422, { type: outcome.type });
    default:
      return adminRpcFailure(outcome, LOG_PREFIX, 'saveSettingsGroups');
  }
}

/**
 * Save one group's form: only the settings it changed, against the values it was loaded with.
 * @param writer - The admin's writer.
 * @param id - The group.
 * @param edit - `values`, the edited values by key as `editedValues` picks them, and `expected`, the stored members the edit was made on.
 * @param locales - The project's locales, the default first.
 */
export async function saveSettings(
  writer: SettingsWriter,
  id: string,
  { values, expected }: { values: SettingValues; expected: ReadonlyArray<StoredMember> },
  locales: ReadonlyArray<string>
) {
  const group = groupOf(id);
  if (!group || !namesFieldsOf(group, expected)) return badInput();
  const read = await readReferences(writer);
  if (!read) return internalError(LOG_PREFIX, 'readReferences');

  const result = settingChanges(group, valuesByKey(expected), values, formOptions(locales, read.references));
  if (result.type === 'invalid') return fail(422, result);
  if (result.changes.length === 0) return { type: 'saved' as const };

  const outcome =
    group.store === 'app'
      ? await writer.saveAppSettings([...expected], result.changes)
      : await writer.saveProjectSettings(valuesByKey(expected), valuesByKey(result.changes));
  switch (outcome.type) {
    case 'saved':
      return group.id === 'languages'
        ? {
            type: 'saved' as const,
            routing: storedLocalesOf({ ...valuesByKey(expected), ...valuesByKey(result.changes) } as Pick<
              ProjectSettings,
              'default_locale' | 'locales'
            >)
          }
        : { type: 'saved' as const };
    case 'changed': {
      const current = await readMembers(writer, group);
      if (!current) return internalError(LOG_PREFIX, 'readMembers');
      return fail(409, { type: 'changed' as const, version: JSON.stringify(current) });
    }
    case 'contestant-limit':
      return fail(422, { type: outcome.type });
    default:
      return adminRpcFailure(outcome, LOG_PREFIX, 'saveSettings');
  }
}

/**
 * What a form of settings is read against.
 * @param locales - The project's locales, the default first.
 * @param references - The rows a setting can refer to.
 */
export function formOptions(locales: ReadonlyArray<string>, references: SettingReferences): SettingsFormOptions {
  return {
    locales,
    pool: POOL,
    constituencyGroups: new Set(Object.keys(references.constituencyGroups)),
    elections: new Set(Object.keys(references.elections)),
    questions: new Set(Object.keys(references.questions))
  };
}

/** Whether the user holds a group's permission; an unread list of permissions leaves it to the database. */
function mayEdit({ permission }: SettingsGroup, { permissions }: PageAccess): boolean {
  return !permissions || permissions.includes(permission);
}

/** Whether the members are those of the group's fields, each once. */
function namesFieldsOf({ fields }: SettingsGroup, members: ReadonlyArray<StoredMember>): boolean {
  const keys = new Set(members.map(keyOf));
  return members.length === fields.length && fields.every((field) => keys.has(keyOf(field)));
}

/**
 * What a group's settings are stored as.
 * @param group - The group.
 * @param stored - The stored settings of the group's store.
 * @returns `version`, the stored members as JSON, which a save of the group is made on; `stored`, the stored values by key; and `unusable`, the keys of the app settings whose stored value the app does not take.
 */
export function storedGroup(
  group: SettingsGroup,
  stored: unknown
): { version: string; stored: SettingValues; unusable: Array<string> } {
  const members = storedMembersOf(group, stored);
  const values = valuesByKey(members);
  return {
    version: JSON.stringify(members),
    stored: values,
    unusable:
      group.store === 'app' ? group.fields.filter((field) => !isUsable(field, values[keyOf(field)])).map(keyOf) : []
  };
}

/** A group's stored members, or null when they could not be read. */
async function readMembers(writer: SettingsWriter, group: SettingsGroup): Promise<Array<StoredMember> | null> {
  if (group.store === 'app') {
    const read = await writer.getStoredSettings();
    return read.type === 'success' ? storedMembersOf(group, read.settings) : null;
  }
  const read = await writer.getProjectSettings();
  return read.type === 'success' ? storedMembersOf(group, read.project) : null;
}

/** The stored app settings, the effective value of each and what they are compared with, or null when one could not be read. */
export async function readAppSettings(
  writer: SettingsWriter
): Promise<{ settings: unknown; values: SettingValues; facts: SettingsFacts & SettingReferences } | null> {
  const [stored, nominated, read] = await Promise.all([
    writer.getStoredSettings(),
    writer.getNominatedTypes(),
    readReferences(writer)
  ]);
  if (stored.type !== 'success' || nominated.type !== 'success' || !read) return null;
  const { references, content } = read;
  const opinionCategories = new Set(
    content.categories.filter((row) => row.category_type === 'opinion' && !row.draft).map(({ id }) => id)
  );
  return {
    settings: stored.settings,
    values: Object.fromEntries(
      APP_SETTING_FIELDS.map((field) => [
        keyOf(field),
        effectiveValue({ store: 'app' }, field, getPath(stored.settings, field.path))
      ])
    ),
    facts: {
      opinionQuestions: content.questions.filter((row) => !row.draft && opinionCategories.has(row.category_id)).length,
      nominated: nominated.nominated,
      ...references
    }
  };
}

type QuestionContent = Extract<Awaited<ReturnType<SettingsWriter['listQuestionsAndCategories']>>, { type: 'success' }>;

/** The rows a setting can refer to and the questions they were read with, or null when they could not be read. */
async function readReferences(
  writer: SettingsWriter
): Promise<{ references: SettingReferences; content: QuestionContent } | null> {
  const [groups, elections, content] = await Promise.all([
    writer.listCollectionRows('constituency_groups', ['name']),
    writer.listCollectionRows('elections', ['name']),
    writer.listQuestionsAndCategories()
  ]);
  if (groups.type !== 'success' || elections.type !== 'success' || content.type !== 'success') return null;
  return {
    references: {
      constituencyGroups: namesById(groups.rows),
      elections: namesById(elections.rows),
      questions: namesById(content.questions)
    },
    content
  };
}

type NamedRow = { id: string; [column: string]: unknown };

function namesById(rows: ReadonlyArray<NamedRow>): Record<string, LocalizedString | null> {
  return Object.fromEntries(rows.map(({ id, name }) => [id, name as LocalizedString | null]));
}

/** The project's own settings, or null when they could not be read. */
export async function readProjectSettings(writer: SettingsWriter): Promise<ProjectSettings | null> {
  const read = await writer.getProjectSettings();
  return read.type === 'success' ? read.project : null;
}

const NO_TIME_OVER: TimeOver = { voters: false, contestants: false };

/** Whether the days of the plan have run out; neither when that cannot be read. */
export async function readTimeOver(writer: SettingsWriter): Promise<TimeOver> {
  const read = await writer.getProjectEntitlements(writer.projectId);
  if (read.type !== 'success') return NO_TIME_OVER;
  const { voters_close_at, contestants_close_at, protected: heldOpen } = read.entitlements;
  return { voters: !heldOpen && isPast(voters_close_at), contestants: isPast(contestants_close_at) };
}

function isPast(date: string | null): boolean {
  return date !== null && Date.parse(date) <= Date.now();
}

/** What only an administrator of the project's account changes. */
async function readAccountSettings(
  writer: SettingsWriter,
  { status }: Pick<ProjectSettings, 'status'>
): Promise<AccountSettings> {
  const [features, host] = await Promise.all([writer.getEnabledFeatures(), writer.getPrimaryHost()]);
  return {
    status,
    features: features.type === 'success' ? features.features : null,
    host: host.type === 'success' ? host.host : null
  };
}
