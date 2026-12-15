import { describe, expect, it } from 'vitest';
import { fieldChanges, isUnchanged } from './fieldChanges';
import type { InterchangeQuestion } from '@openvaa/app-shared';

const OPTIONS = { locales: ['fi', 'en', 'sv'], defaultLocale: 'fi' };

function question(fields: Partial<InterchangeQuestion> = {}): InterchangeQuestion {
  return { external_id: 'q1', type: 'singleChoiceOrdinal', category: 'c1', name: { fi: 'A' }, ...fields };
}

describe('fieldChanges', () => {
  it('lists an added locale', () => {
    expect(fieldChanges(question(), question({ name: { fi: 'A', sv: 'C' } }), OPTIONS)).toEqual([
      { field: 'name', locale: 'sv', before: undefined, after: 'C' }
    ]);
  });

  it('lists a cleared locale', () => {
    expect(fieldChanges(question({ info: { fi: 'I', sv: 'Old' } }), question({ info: { fi: 'I' } }), OPTIONS)).toEqual([
      { field: 'info', locale: 'sv', before: 'Old', after: undefined, cleared: true }
    ]);
  });

  it('lists locales in the project order', () => {
    expect(
      fieldChanges(question({ name: { fi: 'A' } }), question({ name: { sv: 'S', fi: 'B', en: 'E' } }), OPTIONS).map(
        ({ locale }) => locale
      )
    ).toEqual(['fi', 'en', 'sv']);
  });

  it('lists choice label locales, values and order', () => {
    const stored = question({
      choices: [
        { id: '1', label: { fi: 'Yksi' }, normalizableValue: 1 },
        { id: '2', label: { fi: 'Kaksi' }, normalizableValue: 2 }
      ]
    });
    const merged = question({
      choices: [
        { id: '2', label: { fi: 'Kaksi' }, normalizableValue: 5 },
        { id: '1', label: { fi: 'Yksi', sv: 'Ett' }, normalizableValue: 1 }
      ]
    });
    expect(fieldChanges(stored, merged, OPTIONS)).toEqual([
      { field: 'choices', key: 'order', before: ['1', '2'], after: ['2', '1'] },
      { field: 'choices', choiceId: '2', key: 'normalizableValue', before: 2, after: 5 },
      { field: 'choices', choiceId: '1', key: 'label', locale: 'sv', before: undefined, after: 'Ett' }
    ]);
  });

  it('lists a nested custom_data value by its path', () => {
    expect(
      fieldChanges(
        question({ custom_data: { a: { b: 1, c: 3 }, job: 1 } }),
        question({ custom_data: { job: 1, a: { c: 3, b: 2 } } }),
        OPTIONS
      )
    ).toEqual([{ field: 'custom_data', path: ['a', 'b'], before: 1, after: 2 }]);
  });

  it('lists a cleared scalar and a replaced scope', () => {
    expect(
      fieldChanges(
        question({ color: { normal: '#000' }, elections: ['e1'] }),
        question({ elections: ['e1', 'e2'] }),
        OPTIONS
      )
    ).toEqual([
      { field: 'color', path: ['normal'], before: '#000', after: undefined, cleared: true },
      { field: 'elections', before: ['e1'], after: ['e1', 'e2'] }
    ]);
  });

  it('lists every value a create sets', () => {
    const merged = question({
      choices: [
        { id: 'a', label: { fi: 'A' } },
        { id: 'b', label: 'B' }
      ]
    });
    expect(fieldChanges(undefined, merged, OPTIONS)).toEqual([
      { field: 'type', before: undefined, after: 'singleChoiceOrdinal' },
      { field: 'category', before: undefined, after: 'c1' },
      { field: 'name', locale: 'fi', before: undefined, after: 'A' },
      { field: 'choices', key: 'order', before: undefined, after: ['a', 'b'] },
      { field: 'choices', choiceId: 'a', key: 'label', locale: 'fi', before: undefined, after: 'A' },
      { field: 'choices', choiceId: 'b', key: 'label', locale: 'fi', before: undefined, after: 'B' }
    ]);
  });

  it('tells 1 and "1" apart in the order', () => {
    const stored = question({ choices: [{ id: 1, label: { fi: 'A' } }] });
    const merged = question({ choices: [{ id: '1', label: { fi: 'A' } }] });
    expect(fieldChanges(stored, merged, OPTIONS)).toEqual([
      { field: 'choices', key: 'order', before: ['1'], after: ['1'] },
      { field: 'choices', choiceId: '1', key: 'label', locale: 'fi', before: undefined, after: 'A' }
    ]);
  });
});

describe('fieldChanges: canonical no-op', () => {
  it.each<[string, Partial<InterchangeQuestion>, Partial<InterchangeQuestion>]>([
    ['an empty object and an absent one', { custom_data: {} }, {}],
    ['an empty translation and an absent one', { info: { en: '' } }, {}],
    [
      'custom_data key order',
      { custom_data: { a: 1, b: { c: 2, d: 3 } } },
      { custom_data: { b: { d: 3, c: 2 }, a: 1 } }
    ],
    [
      'a plain-text label and the same text in the default locale',
      { choices: [{ id: 'a', label: 'Kyllä' }] },
      { choices: [{ id: 'a', label: { fi: 'Kyllä' } }] }
    ],
    ['an empty scope list and an absent one', { elections: [] }, {}],
    ['null and absent', { subtype: null as unknown as string }, {}]
  ])('%s', (_, stored, merged) => {
    expect(fieldChanges(question(stored), question(merged), OPTIONS)).toEqual([]);
    expect(isUnchanged(question(merged), question(stored), OPTIONS)).toBe(true);
  });

  it('sees a real change', () => {
    expect(isUnchanged(question(), question({ required: false }), OPTIONS)).toBe(false);
  });
});
