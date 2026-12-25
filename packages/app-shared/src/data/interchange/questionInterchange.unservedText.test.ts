import { describe, expect, it } from 'vitest';
import { withUnservedText } from './core/unservedText';
import { QUESTION_FORMAT } from './questionInterchange.schema';
import type { StoredUnservedText } from './core/unservedText';

type Item = { external_id: string } & Record<string, unknown>;

const text: StoredUnservedText = {
  question_categories: new Map([['cat-a', { columns: { name: { da: 'A da' } } }]]),
  questions: new Map([
    ['q-1', { columns: { name: { da: 'Et' }, info: { da: 'Info da' } }, choiceLabels: { '1': { da: 'Ja' } } }],
    ['q-2', { customData: { infoSections: { da: [{ title: 'D' }] }, terms: { da: [] } } }]
  ])
};

/** Items with the given categories and questions. */
function items(question_categories: Array<Item>, questions: Array<Item>) {
  return { question_categories, questions };
}

describe('withUnservedText of categories and questions', () => {
  it('writes the stored unserved keys back into an edited name', () => {
    const result = withUnservedText(
      QUESTION_FORMAT,
      items([], [{ external_id: 'q-1', name: { en: 'New', fi: 'Uusi' } }]),
      text,
      'en'
    );
    expect(result.questions[0].name).toEqual({ en: 'New', fi: 'Uusi', da: 'Et' });
  });

  it('keeps the unserved keys of a value cleared whole and leaves a clear without them null', () => {
    const result = withUnservedText(
      QUESTION_FORMAT,
      items([], [{ external_id: 'q-1', info: null, short_name: null }]),
      text,
      'en'
    );
    expect(result.questions[0].info).toEqual({ da: 'Info da' });
    expect(result.questions[0].short_name).toBeNull();
  });

  it('writes the unserved keys back into each choice label by id, and never into a new choice', () => {
    const result = withUnservedText(
      QUESTION_FORMAT,
      items(
        [],
        [
          {
            external_id: 'q-1',
            choices: [
              { id: '1', label: { en: 'Yes!' } },
              { id: 'new', label: { en: 'New' } }
            ]
          }
        ]
      ),
      text,
      'en'
    );
    expect(result.questions[0].choices).toEqual([
      { id: '1', label: { en: 'Yes!', da: 'Ja' } },
      { id: 'new', label: { en: 'New' } }
    ]);
  });

  it('turns a plain-string label into the default locale with the stored unserved keys', () => {
    const result = withUnservedText(
      QUESTION_FORMAT,
      items([], [{ external_id: 'q-1', choices: [{ id: '1', label: 'Yes' }] }]),
      text,
      'en'
    );
    expect(result.questions[0].choices).toEqual([{ id: '1', label: { en: 'Yes', da: 'Ja' } }]);
  });

  it('writes the stored unserved keys back into each localized record of a custom_data sent or cleared whole', () => {
    const result = withUnservedText(
      QUESTION_FORMAT,
      items(
        [],
        [
          { external_id: 'q-2', custom_data: { min: 2, infoSections: { en: [{ title: 'E' }] } } },
          { external_id: 'q-2', custom_data: null }
        ]
      ),
      text,
      'en'
    );
    expect(result.questions.map(({ custom_data }) => custom_data)).toEqual([
      { min: 2, infoSections: { en: [{ title: 'E' }], da: [{ title: 'D' }] }, terms: { da: [] } },
      { infoSections: { da: [{ title: 'D' }] }, terms: { da: [] } }
    ]);
  });

  it('leaves an item without localized values, a create and a row with no unserved text unchanged, and handles categories', () => {
    const input = items(
      [
        { external_id: 'cat-a', name: { en: 'A2' } },
        { external_id: 'cat-b', name: { en: 'B2' } }
      ],
      [
        { external_id: 'q-1', sort_order: 3 },
        { external_id: 'q-new', name: { en: 'Fresh' } }
      ]
    );
    const before = structuredClone(input);
    const result = withUnservedText(QUESTION_FORMAT, input, text, 'en');
    expect(result.question_categories).toEqual([
      { external_id: 'cat-a', name: { en: 'A2', da: 'A da' } },
      { external_id: 'cat-b', name: { en: 'B2' } }
    ]);
    expect(result.questions).toEqual(before.questions);
    expect(input).toEqual(before);
  });
});
