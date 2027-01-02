import { describe, expect, it } from 'vitest';
import { keyOf, SETTINGS_GROUPS } from './settingsFields';
import { findSettings, settingsIndex } from './settingsSearch';
import type { TranslationKey } from '#types/index.ts';
import type { SettingsGroup } from './settingsFields';

const WORDS: Record<string, string> = {
  'g.results': 'Results',
  'g.look': 'Look',
  'f.cards': 'Card contents',
  'f.cards.hint': 'What a card shows',
  'o.portrait': 'Portrait',
  'o.answers': 'Matching answers',
  'f.hero': 'Héro image',
  'f.dark': 'Dark mode'
};

function t(key: TranslationKey): string {
  return WORDS[key] ?? key;
}

function key(text: string): TranslationKey {
  return text as TranslationKey;
}

const GROUPS = [
  {
    id: 'results',
    store: 'app',
    permission: 'project.edit_app_settings',
    title: key('g.results'),
    intro: key('g.results'),
    fields: [
      {
        path: ['results', 'cards'],
        type: 'choiceList',
        label: key('f.cards'),
        hint: key('f.cards.hint'),
        options: { portrait: key('o.portrait'), answers: key('o.answers') }
      }
    ]
  },
  {
    id: 'look',
    store: 'app',
    permission: 'project.edit_app_settings',
    title: key('g.look'),
    intro: key('g.look'),
    fields: [
      { path: ['look', 'hero'], type: 'text', label: key('f.hero') },
      { path: ['look', 'dark'], type: 'boolean', label: key('f.dark') }
    ]
  }
] as unknown as ReadonlyArray<SettingsGroup>;

const INDEX = settingsIndex(GROUPS, t);

function found(search: string, only?: ReadonlySet<string>): Array<string> {
  return findSettings(INDEX, search, only).flatMap(({ fields }) =>
    fields.map(({ field, choice }) => (choice ? `${keyOf(field)} (${choice})` : keyOf(field)))
  );
}

describe('findSettings', () => {
  it('finds every setting for an empty search, in the groups’ order', () => {
    expect(found('  ')).toEqual(['results.cards', 'look.hero', 'look.dark']);
  });

  it('takes the start of any word of the name, the hint and the group, in any order', () => {
    expect(found('sho car')).toEqual(['results.cards']);
    expect(found('look')).toEqual(['look.hero', 'look.dark']);
    expect(found('ard')).toEqual([]);
  });

  it('disregards case and accents', () => {
    expect(found('HERO')).toEqual(['look.hero']);
    expect(found('héro')).toEqual(['look.hero']);
  });

  it('names the choice that alone holds the words the setting lacks', () => {
    expect(found('portrait')).toEqual(['results.cards (Portrait)']);
    expect(found('card match')).toEqual(['results.cards (Matching answers)']);
    expect(found('portrait answers')).toEqual([]);
  });

  it('searches only among the settings named', () => {
    expect(found('', new Set(['look.dark']))).toEqual(['look.dark']);
    expect(found('hero', new Set(['look.dark']))).toEqual([]);
  });
});

describe('the settings of the app', () => {
  it('have keys of their own across the groups, which the page of all groups relies on', () => {
    const keys = SETTINGS_GROUPS.flatMap(({ fields }) => fields.map(keyOf));
    expect(new Set(keys).size).toBe(keys.length);
  });
});
