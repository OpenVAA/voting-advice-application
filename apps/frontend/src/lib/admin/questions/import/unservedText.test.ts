import { describe, expect, it } from 'vitest';
import { storedUnservedText, withStoredUnservedText } from './unservedText';
import type { ImportCommit } from './importPlan.type';

const LOCALES = ['en', 'fi', 'sv'];

/** A stored row with only the columns the helpers read. */
function row(external_id: string, columns: Record<string, unknown> = {}) {
  return { external_id, name: null, short_name: null, info: null, ...columns };
}

const categories = [row('cat-a', { name: { en: 'A', da: 'A da' } }), row('cat-b', { name: { en: 'B' } })];
const questions = [
  row('q-1', {
    name: { en: 'One', fi: 'Yksi', da: 'Et' },
    info: { en: 'Info', da: 'Info da' },
    choices: [
      { id: 1, label: { en: 'Yes', da: 'Ja' } },
      { id: 'no', label: { en: 'No' } },
      { id: 'plain', label: 'Plain' }
    ]
  }),
  row('q-2', { name: { en: 'Two' }, choices: null })
];
const text = storedUnservedText(categories, questions, LOCALES);

/** Commit items with the given categories and questions. */
function items(
  question_categories: ImportCommit['items']['question_categories'],
  questionItems: ImportCommit['items']['questions']
): ImportCommit['items'] {
  return { question_categories, questions: questionItems };
}

describe('storedUnservedText', () => {
  it('collects the unserved keys of each localized column and choice label by external id', () => {
    expect([...text.categories]).toEqual([['cat-a', { name: { da: 'A da' } }]]);
    expect([...text.questions]).toEqual([
      ['q-1', { name: { da: 'Et' }, info: { da: 'Info da' }, choiceLabels: { '1': { da: 'Ja' } } }]
    ]);
  });
});

describe('withStoredUnservedText', () => {
  it('writes the stored unserved keys back into an edited name', () => {
    const result = withStoredUnservedText(
      items([], [{ external_id: 'q-1', name: { en: 'New', fi: 'Uusi' } }]),
      text,
      'en'
    );
    expect(result.questions[0].name).toEqual({ en: 'New', fi: 'Uusi', da: 'Et' });
  });

  it('keeps the unserved keys of a value cleared whole and leaves a clear without them null', () => {
    const result = withStoredUnservedText(
      items([], [{ external_id: 'q-1', info: null, short_name: null }]),
      text,
      'en'
    );
    expect(result.questions[0].info).toEqual({ da: 'Info da' });
    expect(result.questions[0].short_name).toBeNull();
  });

  it('writes the unserved keys back into each choice label by id, and never into a new choice', () => {
    const result = withStoredUnservedText(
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
    const result = withStoredUnservedText(
      items([], [{ external_id: 'q-1', choices: [{ id: '1', label: 'Yes' }] }]),
      text,
      'en'
    );
    expect(result.questions[0].choices).toEqual([{ id: '1', label: { en: 'Yes', da: 'Ja' } }]);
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
    const result = withStoredUnservedText(input, text, 'en');
    expect(result.question_categories).toEqual([
      { external_id: 'cat-a', name: { en: 'A2', da: 'A da' } },
      { external_id: 'cat-b', name: { en: 'B2' } }
    ]);
    expect(result.questions).toEqual(before.questions);
    expect(input).toEqual(before);
  });
});
