import { QUESTION_FORMAT } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import * as changes from '#lib/admin/collections/import/fieldChanges.ts';
import { QUESTION_CHANGE_ORDER } from './planQuestionImport';
import type { InterchangeQuestion } from '@openvaa/app-shared';

const SHAPE = changes.changeShape(QUESTION_FORMAT, QUESTION_CHANGE_ORDER);
const fieldChanges = changes.fieldChanges.bind(null, SHAPE);
const isUnchanged = changes.isUnchanged.bind(null, SHAPE);
const OPTIONS = { locales: ['fi', 'en', 'sv'], defaultLocale: 'fi' };

function question(fields: Partial<InterchangeQuestion> = {}): InterchangeQuestion {
  return { external_id: 'q1', type: 'singleChoiceOrdinal', category: 'c1', name: { fi: 'A' }, ...fields };
}

describe('fieldChanges', () => {
  it('lists an added locale', () => {
    expect(fieldChanges(question(), question({ name: { fi: 'A', sv: 'C' } }), OPTIONS)).toEqual([
      { ref: { at: 'locale', field: 'name', locale: 'sv' }, before: undefined, after: 'C' }
    ]);
  });

  it('lists a cleared locale', () => {
    expect(fieldChanges(question({ info: { fi: 'I', sv: 'Old' } }), question({ info: { fi: 'I' } }), OPTIONS)).toEqual([
      { ref: { at: 'locale', field: 'info', locale: 'sv' }, before: 'Old', after: undefined, cleared: true }
    ]);
  });

  it('lists locales in the project order', () => {
    expect(
      fieldChanges(question({ name: { fi: 'A' } }), question({ name: { sv: 'S', fi: 'B', en: 'E' } }), OPTIONS).map(
        ({ ref }) => ref.at === 'locale' && ref.locale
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
      { ref: { at: 'choiceOrder' }, before: ['1', '2'], after: ['2', '1'] },
      { ref: { at: 'choiceValue', choiceId: '2' }, before: 2, after: 5 },
      { ref: { at: 'choiceLabel', choiceId: '1', locale: 'sv' }, before: undefined, after: 'Ett' }
    ]);
  });

  it('lists a nested custom_data value by its path', () => {
    expect(
      fieldChanges(
        question({ custom_data: { a: { b: 1, c: 3 }, job: 1 } }),
        question({ custom_data: { job: 1, a: { c: 3, b: 2 } } }),
        OPTIONS
      )
    ).toEqual([{ ref: { at: 'path', field: 'custom_data', path: ['a', 'b'] }, before: 1, after: 2 }]);
  });

  it('lists a cleared scalar and a replaced scope', () => {
    expect(
      fieldChanges(
        question({ color: { normal: '#000' }, elections: ['e1'] }),
        question({ elections: ['e1', 'e2'] }),
        OPTIONS
      )
    ).toEqual([
      { ref: { at: 'path', field: 'color', path: ['normal'] }, before: '#000', after: undefined, cleared: true },
      { ref: { at: 'field', field: 'elections' }, before: ['e1'], after: ['e1', 'e2'] }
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
      { ref: { at: 'field', field: 'type' }, before: undefined, after: 'singleChoiceOrdinal' },
      { ref: { at: 'field', field: 'category' }, before: undefined, after: 'c1' },
      { ref: { at: 'locale', field: 'name', locale: 'fi' }, before: undefined, after: 'A' },
      { ref: { at: 'choiceOrder' }, before: undefined, after: ['a', 'b'] },
      { ref: { at: 'choiceLabel', choiceId: 'a', locale: 'fi' }, before: undefined, after: 'A' },
      { ref: { at: 'choiceLabel', choiceId: 'b', locale: 'fi' }, before: undefined, after: 'B' }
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
