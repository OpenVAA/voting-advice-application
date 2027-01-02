import { SETTINGS_GROUPS, defaultOf, keyOf } from '#lib/admin/settings/settingsFields.ts';
import { initialValues, questionOf, sameSetting, servedTypesOf } from '#lib/admin/settings/settingsForm.ts';
import { LOCALES } from './bed.svelte';
import { t } from './stubs/t';
import type { SettingField, SettingsGroup } from '#lib/admin/settings/settingsFields.ts';
import type { RegistrationValue, SettingValues } from '#lib/admin/settings/settingsForm.ts';

export type Found = { group: SettingsGroup; fields: Array<{ field: SettingField; /** The choice that was found, where nothing visible says why the setting is listed. */ choice?: string }> };

/** The groups and settings of the app itself. The default language is chosen in the list of languages, so it has no field of its own. */
export const GROUPS = SETTINGS_GROUPS.map((group) => ({ ...group, fields: group.fields.filter((f) => f.type !== 'defaultLocale') }));
export const SETTING_COUNT = GROUPS.flatMap((g) => g.fields).length;
const POOL = LOCALES.map((l) => l.code);
const WAYS = ['identity_provider', 'email', 'code'];

/** What the invented project has stored. The rest follows the defaults. */
const STORED: SettingValues = {
  name: 'Parliamentary 2027',
  open_for_voters: false,
  locales: ['en', 'fi', 'sv'],
  default_locale: 'en',
  'admin.email': 'help@example.org',
  'privacy.controllerName': 'Meridian Media',
  'access.contestantApp': true,
  'contestantApp.servedEntityTypes': { candidate: { registrationModes: ['email', 'identity_provider'] } },
  'questions.showQuestionNumber': false,
  'matching.minimumAnswers': 8,
  'survey.linkTemplate': 'https://survey.example.org/?id={sessionId}',
  'survey.showIn': []
};
export const storedValues = (): SettingValues => Object.assign({}, ...SETTINGS_GROUPS.map((g) => initialValues(g, STORED, POOL)));

export const settingId = (key: string) => `setting-${key.replaceAll('.', '-')}`;
/** Where an error's link leads: the field itself, or its first text. */
export const controlId = (field: SettingField) => `${settingId(keyOf(field))}${field.type === 'localized' ? '-en' : field.type === 'registration' ? '-types' : ''}`;
export const differs = (group: SettingsGroup, field: SettingField, values: SettingValues) => group.store === 'app' && !sameSetting(field, values[keyOf(field)], defaultOf(field) ?? null);

const choicesOf = (field: SettingField): Array<string> => [
  ...Object.values(field.options ?? {}).map((key) => t(key)),
  ...(field.unset ? [t(field.unset)] : []),
  ...(field.type === 'registration' ? WAYS.map((way) => t(`adminApp.settings.options.registration.${way}`)) : []),
  ...(field.type === 'locales' ? [t('adminApp.settings.fields.project.defaultLocale'), ...LOCALES.map((l) => l.name)] : [])
];
/** Text as it is compared: small letters without accents, one space between words. */
const plain = (text: string) => ` ${text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}`;
const INDEX = GROUPS.map((group) => ({
  group,
  title: plain(t(group.title)),
  fields: group.fields.map((field) => ({ field, seen: plain([t(field.label), field.hint ? t(field.hint) : ''].join(' ')), choices: choicesOf(field).map((text) => ({ text, plain: plain(text) })) }))
}));

/** The settings that have every word of the search at the start of a word of their name, hint, group or choices. */
export function findSettings(search: string, only?: ReadonlySet<string>): Array<Found> {
  const words = plain(search).split(' ').filter(Boolean).map((w) => ` ${w}`);
  return INDEX.flatMap(({ group, title, fields }) => {
    const found = fields.flatMap(({ field, seen, choices }) => {
      if (only && !only.has(keyOf(field))) return [];
      const hidden = words.filter((w) => !`${title}${seen}`.includes(w));
      if (!hidden.length) return [{ field }];
      const choice = choices.find((c) => hidden.every((w) => c.plain.includes(w)));
      return choice ? [{ field, choice: choice.text }] : [];
    });
    return found.length ? [{ group, fields: found }] : [];
  });
}

/** A setting's default in words. */
export function defaultText(field: SettingField, questionName: (id: string) => string): string {
  const value = defaultOf(field);
  const word = (option: string) => (field.options?.[option] ? t(field.options[option]) : option);
  const list = (words: Array<string>) => words.join(', ') || 'none';
  switch (field.type) {
    case 'boolean':
      return value ? 'Yes' : 'No';
    case 'choice':
    case 'autoBoolean':
      return value != null && value !== '' ? word(String(value)) : field.unset ? t(field.unset) : 'none';
    case 'choiceList':
      return list(((value ?? []) as Array<string>).map(word));
    case 'cardContents':
      return list(((value ?? []) as Array<never>).map((item) => (questionOf(item) ? questionName(questionOf(item)!) : word(item))));
    case 'registration':
      return list(
        servedTypesOf(value as RegistrationValue).map((type) => {
          const ways = (value as RegistrationValue)[type]!.registrationModes.map((mode) => t(`adminApp.settings.options.registration.${mode}`));
          return `${t(`adminApp.settings.registration.${type}`)} (${ways.join(', ') || t('adminApp.settings.registration.noModes')})`;
        })
      );
    default:
      return value == null || value === '' ? 'empty' : String(value);
  }
}

/** What is wrong with a changed value. */
export function problemOf(field: SettingField, value: unknown): string | undefined {
  const name = t(field.label);
  const empty = value == null || value === '' || (Array.isArray(value) && !value.length);
  if (empty) return field.required ? `${name}: fill this in` : undefined;
  if (field.type === 'email' && !/^\S+@\S+\.\S+$/.test(String(value))) return `${name}: write a whole email address`;
  if (field.type === 'url' && !/^https?:\/\/\S+$/.test(String(value))) return `${name}: start the address with https://`;
  if (field.type === 'number' && field.min != null && Number(value) < field.min) return `${name}: at least ${field.min}`;
}
