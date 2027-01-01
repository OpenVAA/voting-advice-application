/**
 * The search of the settings page: which settings a text finds, in the words of the language in use.
 */

import { keyOf } from './settingsFields';
import type { TranslationKey } from '#types/index.ts';
import type { SettingField, SettingsGroup } from './settingsFields';

/** A setting a search found. `choice` is the choice that alone holds some of the search's words. */
export type FoundSetting = { field: SettingField; choice?: string };

/** A group with the settings a search found in it, in the group's order. */
export type FoundGroup = { group: SettingsGroup; fields: Array<FoundSetting> };

/** The groups' words as a search reads them. */
export type SettingsIndex = ReadonlyArray<{
  group: SettingsGroup;
  title: string;
  fields: ReadonlyArray<{ field: SettingField; seen: string; choices: ReadonlyArray<{ text: string; plain: string }> }>;
}>;

/**
 * Words without case, accents and punctuation, each after one space, so that ` word` matches the start of a word.
 */
function plain(text: string): string {
  const words = text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return words.map((word) => ` ${word}`).join('');
}

/**
 * Read the words of the groups once for a language.
 * @param groups - The groups shown.
 * @param t - The translation function of the language in use.
 */
export function settingsIndex(groups: ReadonlyArray<SettingsGroup>, t: (key: TranslationKey) => string): SettingsIndex {
  return groups.map((group) => ({
    group,
    title: plain(t(group.title)),
    fields: group.fields.map((field) => ({
      field,
      seen: plain(`${t(field.label)} ${field.hint ? t(field.hint) : ''}`),
      choices: [...Object.values(field.options ?? {}), ...(field.unset ? [field.unset] : [])].map((key) => ({
        text: t(key),
        plain: plain(t(key))
      }))
    }))
  }));
}

/**
 * The settings that have every word of a search at the start of a word of their name, hint, group or choices, in any order.
 * @param index - See {@link settingsIndex}.
 * @param search - The text searched for. An empty one finds every setting.
 * @param only - The keys of the settings the search is made among. @default all
 * @returns The groups with a setting found. A setting found only with the words of one choice names that choice.
 */
export function findSettings(index: SettingsIndex, search: string, only?: ReadonlySet<string>): Array<FoundGroup> {
  const words = plain(search)
    .split(' ')
    .filter(Boolean)
    .map((word) => ` ${word}`);
  return index.flatMap(({ group, title, fields }) => {
    const found = fields.flatMap(({ field, seen, choices }): Array<FoundSetting> => {
      if (only && !only.has(keyOf(field))) return [];
      const missing = words.filter((word) => !`${title}${seen}`.includes(word));
      if (missing.length === 0) return [{ field }];
      const choice = choices.find((entry) => missing.every((word) => entry.plain.includes(word)));
      return choice ? [{ field, choice: choice.text }] : [];
    });
    return found.length > 0 ? [{ group, fields: found }] : [];
  });
}
