import {
  getPath,
  isMailSenderName,
  isPlainObject,
  SERVED_ENTITY_TYPES,
  StoredSettingsSchema
} from '@openvaa/app-shared';
import { z } from 'zod';
import { mergeLocalizedField } from '#lib/admin/contestants/localizedField.ts';
import { normalizeLocalizedName, sameLocalizedName } from '#lib/utils/localizedText.ts';
import { defaultOf, keyOf } from './settingsFields';
import type { LocalizedString, QuestionInCardContent, RegistrationMode, ServedEntityType } from '@openvaa/app-shared';
import type { SettingField, SettingsGroup } from './settingsFields';

/**
 * A form of settings, read in the browser and on the server by the same rules: what its controls are filled with, what is wrong with a value, and which stored members a save changes.
 *
 * A form's values are JSON by the field's key, `null` for none. A value equal to the default is never stored: it is removed, so that the setting follows the default again.
 */

/** What is wrong with a setting. */
export type SettingErrorCode = 'missing' | 'invalid' | 'tooLong' | 'tooSmall' | 'unknown' | 'misfit';

/** One error of the form: at most one per field. */
export type SettingError = { field: string; code: SettingErrorCode };

/** The values of a form, or the stored ones, by the field's key. */
export type SettingValues = Record<string, unknown>;

/** A stored member at a path; one without a `value` is not stored. */
export type StoredMember = { path: Array<string>; value?: unknown };

/** What a form is read against. */
export type SettingsFormOptions = {
  /** The project's locales, the default first. */
  locales: ReadonlyArray<string>;
  /** Every locale a project can offer. */
  pool: ReadonlyArray<string>;
  /** The ids of the project's constituency groups. */
  constituencyGroups: ReadonlySet<string>;
  /** The ids of the project's elections. */
  elections: ReadonlySet<string>;
  /** The ids of the project's questions. */
  questions: ReadonlySet<string>;
};

/** What a save changes, or what keeps it from being made. */
export type SettingChanges =
  { type: 'ok'; changes: Array<StoredMember> } | { type: 'invalid'; errors: Array<SettingError> };

/** The value of a `registration` field. */
export type RegistrationValue = Partial<Record<ServedEntityType, { registrationModes: Array<RegistrationMode> }>>;

/** The value of a `cardContents` field. */
export type CardContentsValue = Array<string | QuestionInCardContent>;

/** An email address as the settings take it. */
export const EmailSchema = z.email().max(254);

/**
 * Read a form of settings: check every changed value and tell the stored members a save changes. A value that the form left as it was is not checked, so that a setting stored by other means never keeps another one from being saved.
 * @param group - The group.
 * @param stored - The stored values by key that the save is made against.
 * @param values - The values the form posts, as `editedValues` picks them. A setting left out is not changed, and neither is a language left out of a text.
 * @param options - See {@link SettingsFormOptions}.
 */
export function settingChanges(
  group: SettingsGroup,
  stored: SettingValues,
  values: SettingValues,
  options: SettingsFormOptions
): SettingChanges {
  const errors: Array<SettingError> = [];
  const changes: Array<StoredMember> = [];
  /** Every value as it would be after the save. */
  const next: SettingValues = {};
  const initial = initialValues(group, stored, options.pool);
  for (const field of group.fields) {
    const key = keyOf(field);
    const before = initial[key];
    next[key] = before;
    if (!Object.hasOwn(values, key)) continue;
    const posted = postedValue(field, values[key], before);
    if (sameSetting(field, posted, before)) continue;
    const read = readSetting(field, posted, before, options);
    if ('code' in read) {
      errors.push({ field: key, code: read.code });
      continue;
    }
    next[key] = read.value;
    const path = [...field.path];
    const value = storedForm(group, field, read.value, stored[key], options);
    if (group.store === 'project') changes.push({ path, value });
    else changes.push(value === null || sameSetting(field, value, defaultOf(field)) ? { path } : { path, value });
  }
  const failed = new Set(errors.map(({ field }) => field));
  const touched = [...failed, ...changes.map(keyOf)];
  errors.push(...misfits(next, touched, options).filter(({ field }) => !failed.has(field)));
  for (const app of NOTIFIED_APPS)
    if (touched.some((key) => key.startsWith(app))) completeNotification(app, next, stored, changes);
  return errors.length > 0 ? { type: 'invalid', errors } : { type: 'ok', changes };
}

/**
 * What the form's controls are filled with.
 * @param group - The group.
 * @param stored - The stored values by key.
 * @param pool - Every locale a project can offer, which a project that stores no languages does.
 */
export function initialValues(group: SettingsGroup, stored: SettingValues, pool: ReadonlyArray<string>): SettingValues {
  return Object.fromEntries(
    group.fields.map((field) => {
      const value = effectiveValue(group, field, stored[keyOf(field)]);
      return [keyOf(field), field.type === 'locales' ? offeredLocales(value, pool) : value];
    })
  );
}

/**
 * The value in effect: the stored one, or the default when none is stored or the app does not take the stored one.
 * @param group - The field's group.
 * @param field - The field.
 * @param stored - The stored value.
 */
export function effectiveValue({ store }: Pick<SettingsGroup, 'store'>, field: SettingField, stored: unknown): unknown {
  if (store === 'project') return stored ?? null;
  if (field.type === 'boolean' && typeof stored === 'boolean') return stored;
  return (isUsable(field, stored) ? stored : undefined) ?? defaultOf(field) ?? null;
}

/**
 * Whether the app takes a stored value of an app setting. It ignores one of another shape and applies the default.
 * @param field - The field.
 * @param stored - The stored value.
 */
export function isUsable({ path }: SettingField, stored: unknown): boolean {
  if (stored === undefined) return true;
  const object = path.reduceRight<unknown>((value, key) => ({ [key]: value }), stored);
  const parsed = StoredSettingsSchema.safeParse(object);
  // The schema drops an invalid value of some members instead of refusing it.
  if (parsed.success) return getPath(parsed.data, path) !== undefined;
  return !parsed.error.issues.some((issue) => path.every((key, i) => issue.path[i] === key));
}

/** The locales of the pool that a stored list offers, in the pool's order; every one when none is stored. */
function offeredLocales(stored: unknown, pool: ReadonlyArray<string>): Array<string> {
  return pool.filter((locale) => !isTextList(stored) || stored.includes(locale));
}

/**
 * Whether two values of a setting mean the same. The order of a list is not told apart.
 * @param field - The field.
 * @param a - One value.
 * @param b - The other.
 */
export function sameSetting({ type }: SettingField, a: unknown, b: unknown): boolean {
  if (type === 'localized') return sameLocalizedName(a as LocalizedString | null, b as LocalizedString | null);
  return canonical(a) === canonical(b);
}

/** A value as text that is the same for every order of its lists and members, and for no value and an empty list. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return value.length === 0 ? 'null' : `[${value.map(canonical).sort().join()}]`;
  if (value !== null && typeof value === 'object')
    return `{${Object.entries(value)
      .filter(([, member]) => member !== undefined)
      .map(([key, member]) => `${JSON.stringify(key)}:${canonical(member)}`)
      .sort()
      .join()}}`;
  return JSON.stringify(value === '' ? null : (value ?? null));
}

/** A posted value, `null` for none; a text with the languages that the form left out as they were. */
function postedValue({ type }: SettingField, posted: unknown, before: unknown): unknown {
  return type === 'localized' && isPlainObject(posted)
    ? { ...(before as LocalizedString | null), ...posted }
    : (posted ?? null);
}

/** One posted value, `null` for none, or what is wrong with it. */
function readSetting(
  field: SettingField,
  posted: unknown,
  before: unknown,
  { locales, pool, constituencyGroups, elections, questions }: SettingsFormOptions
): { value: unknown } | { code: SettingErrorCode } {
  const { type, required, min = 0, maxLength = Infinity, options = {}, unset } = field;
  switch (type) {
    case 'boolean':
      return typeof posted === 'boolean' ? { value: posted } : { code: 'invalid' };
    case 'autoBoolean':
      return posted === null || typeof posted === 'boolean' ? { value: posted } : { code: 'invalid' };
    case 'number':
      if (posted === null || posted === '') return { value: null };
      if (!Number.isSafeInteger(posted)) return { code: 'invalid' };
      return (posted as number) < min ? { code: 'tooSmall' } : { value: posted };
    case 'text':
    case 'url':
    case 'email':
    case 'date':
    case 'senderName': {
      if (posted !== null && typeof posted !== 'string') return { code: 'invalid' };
      const text = posted?.trim() ?? '';
      if (!text) return required ? { code: 'missing' } : { value: null };
      if (text.length > maxLength) return { code: 'tooLong' };
      const valid =
        type === 'text' ||
        (type === 'url' && /^https?:\/\/\S+$/i.test(text)) ||
        (type === 'email' && EmailSchema.safeParse(text).success) ||
        (type === 'date' && z.iso.date().safeParse(text).success) ||
        (type === 'senderName' && isMailSenderName(text));
      return valid ? { value: text } : { code: 'invalid' };
    }
    case 'choice':
      if (!posted) return unset ? { value: null } : { code: 'missing' };
      return Object.hasOwn(options, String(posted)) ? { value: posted } : { code: 'unknown' };
    case 'constituencyGroup':
    case 'election':
      if (!posted) return { value: null };
      return (type === 'election' ? elections : constituencyGroups).has(String(posted))
        ? { value: posted }
        : { code: 'unknown' };
    case 'defaultLocale':
      return pool.includes(String(posted)) ? { value: posted } : { code: 'missing' };
    case 'locales':
      if (!isTextList(posted) || !posted.every((code) => pool.includes(code))) return { code: 'invalid' };
      return posted.length > 0 ? { value: pool.filter((code) => posted.includes(code)) } : { code: 'missing' };
    case 'choiceList': {
      if (posted !== null && !isTextList(posted)) return { code: 'invalid' };
      const known = [...new Set([...((before ?? []) as Array<string>), ...Object.keys(options)])];
      if (posted?.some((value) => !known.includes(value))) return { code: 'unknown' };
      // An empty list is stored where the default is not empty.
      if (!posted?.length) return required ? { code: 'missing' } : { value: defaultOf(field) ? [] : null };
      return { value: known.filter((value) => posted.includes(value)) };
    }
    case 'cardContents':
      return readCardContents(posted, (before ?? []) as CardContentsValue, Object.keys(options), questions);
    case 'registration':
      return readRegistration(posted);
    case 'localized': {
      const parsed = z.record(z.string(), z.string()).nullable().safeParse(posted);
      if (!parsed.success) return { code: 'invalid' };
      const texts = Object.fromEntries(
        Object.entries(parsed.data ?? {})
          .filter(([locale]) => locales.includes(locale))
          .map(([locale, text]) => [locale, text.trim()])
      );
      return Object.values(texts).some(({ length }) => length > maxLength) ? { code: 'tooLong' } : { value: texts };
    }
  }
}

const CardContentSchema = z.array(
  z.union([
    z.string(),
    z.strictObject({
      question: z.string(),
      hideLabel: z.boolean().optional(),
      format: z.enum(['default', 'tag']).optional()
    })
  ])
);

/** The contents of an entity card. A question the project does not have is taken only when it was there before. */
function readCardContents(
  posted: unknown,
  before: CardContentsValue,
  options: ReadonlyArray<string>,
  questions: ReadonlySet<string>
): { value: CardContentsValue } | { code: SettingErrorCode } {
  const parsed = CardContentSchema.safeParse(posted ?? []);
  if (!parsed.success) return { code: 'invalid' };
  const known = new Set<string>([...options, ...before.filter((item) => typeof item === 'string')]);
  const knownQuestions = new Set([...questions, ...before.flatMap((item) => questionOf(item) ?? [])]);
  const valid = parsed.data.every((item) => {
    const question = questionOf(item);
    return question === undefined ? known.has(item as string) : knownQuestions.has(question);
  });
  return valid ? { value: parsed.data } : { code: 'unknown' };
}

/** The question a content of a card names. */
export function questionOf(item: CardContentsValue[number]): string | undefined {
  return typeof item === 'object' ? item.question : undefined;
}

/** The served entity types with their registration modes, in canonical order. */
function readRegistration(posted: unknown): { value: unknown } | { code: SettingErrorCode } {
  const parsed = StoredSettingsSchema.safeParse({ contestantApp: { servedEntityTypes: posted ?? {} } });
  if (parsed.success) return { value: parsed.data.contestantApp?.servedEntityTypes };
  return { code: Object.keys(posted ?? {}).length === 0 ? 'missing' : 'invalid' };
}

function isTextList(value: unknown): value is Array<string> {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/** A value as it is stored: texts in locales the form does not show are kept, and a project that offers every locale stores no list. */
function storedForm(
  { store }: SettingsGroup,
  { type }: SettingField,
  value: unknown,
  stored: unknown,
  { locales, pool }: SettingsFormOptions
): unknown {
  if (type === 'localized')
    return mergeLocalizedField((stored ?? null) as LocalizedString | null, value as Record<string, string>, locales);
  if (store === 'project' && type === 'locales') return (value as Array<string>).length === pool.length ? null : value;
  return value;
}

/** What one value contradicts in another of the same form, among the settings the form changed. */
function misfits(
  values: SettingValues,
  touched: ReadonlyArray<string>,
  { locales }: SettingsFormOptions
): Array<SettingError> {
  const errors: Array<SettingError> = [];
  for (const app of NOTIFIED_APPS)
    if (touched.some((key) => key.startsWith(app)) && hasNotification(app, values))
      for (const part of ['title', 'content']) {
        const text = values[`${app}${part}`] as LocalizedString | null;
        if (!text?.[locales[0]]?.trim()) errors.push({ field: `${app}${part}`, code: 'missing' });
      }
  if (touched.some((key) => key.startsWith('survey.')))
    if ((values['survey.showIn'] as Array<string> | null)?.length && !values['survey.linkTemplate'])
      errors.push({ field: 'survey.linkTemplate', code: 'misfit' });
  if ('default_locale' in values && !(values.locales as Array<string>).includes(values.default_locale as string))
    errors.push({ field: 'default_locale', code: 'misfit' });
  return errors;
}

/** The start of the keys of each app's notification. */
const NOTIFIED_APPS = ['notifications.voterApp.', 'notifications.contestantApp.'];

/** Whether a notification is shown, or has a text in the project's languages or an icon. */
function hasNotification(app: string, values: SettingValues): boolean {
  const texts = ['title', 'content'].map((part) => values[`${app}${part}`] as LocalizedString | null);
  return !!values[`${app}show`] || !!values[`${app}icon`] || texts.some((text) => normalizeLocalizedName(text));
}

/** Complete the changes of a notification. One with a text or an icon also stores `show`, because the app ignores a notification without it. An empty one has all its members removed. */
function completeNotification(
  app: string,
  next: SettingValues,
  stored: SettingValues,
  changes: Array<StoredMember>
): void {
  const parts = hasNotification(app, next) ? { show: next[`${app}show`] } : NO_NOTIFICATION;
  for (const [part, value] of Object.entries(parts)) {
    const key = `${app}${part}`;
    const index = changes.findIndex((change) => keyOf(change) === key);
    if (index >= 0) changes.splice(index, 1);
    if (value !== stored[key])
      changes.push(value === undefined ? { path: key.split('.') } : { path: key.split('.'), value });
  }
}

const NO_NOTIFICATION = { show: undefined, title: undefined, content: undefined, icon: undefined };

/**
 * What a form posts: the settings the admin edited and, of a text in several languages, the languages edited. A save over a newer version then leaves alone what somebody else changed.
 * @param group - The group.
 * @param initial - What the form's controls were filled with.
 * @param values - The form's values.
 * @param locales - The locales the form shows a text in.
 */
export function editedValues(
  { fields }: SettingsGroup,
  initial: SettingValues,
  values: SettingValues,
  locales: ReadonlyArray<string>
): SettingValues {
  const edited = fields.filter((field) => !sameSetting(field, values[keyOf(field)], initial[keyOf(field)]));
  return Object.fromEntries(
    edited.map((field) => {
      const key = keyOf(field);
      if (field.type !== 'localized') return [key, values[key] ?? null];
      const changed = locales.filter(
        (locale) => textIn(values[key], locale).trim() !== textIn(initial[key], locale).trim()
      );
      return [key, Object.fromEntries(changed.map((locale) => [locale, textIn(values[key], locale)]))];
    })
  );
}

/** The text of a `localized` value in a locale; empty for none. */
function textIn(value: unknown, locale: string): string {
  return (value as LocalizedString | null)?.[locale] ?? '';
}

/** The stored members a group's fields name. */
export function storedMembersOf({ fields }: SettingsGroup, stored: unknown): Array<StoredMember> {
  return fields.map(({ path }) => {
    const value = getPath(stored, path);
    return value === undefined ? { path: [...path] } : { path: [...path], value };
  });
}

/** The stored values by the field's key. */
export function valuesByKey(members: ReadonlyArray<StoredMember>): SettingValues {
  return Object.fromEntries(members.map((member) => [keyOf(member), member.value]));
}

/** The entity types a `registration` value serves, in canonical order. */
export function servedTypesOf(value: RegistrationValue | null): Array<ServedEntityType> {
  return SERVED_ENTITY_TYPES.filter((type) => value?.[type]);
}
