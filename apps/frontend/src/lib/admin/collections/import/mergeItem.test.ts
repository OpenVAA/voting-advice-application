import { QUESTION_CATEGORY_COLLECTION, QUESTION_COLLECTION } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { QUESTION_PLANNER_KEYS } from '#lib/admin/questions/import/planQuestionImport.ts';
import { mergeItem } from './mergeItem';
import type {
  CategoryPatch,
  ImportPathValue,
  InterchangeCategory,
  InterchangeCollection,
  InterchangeQuestion,
  QuestionPatch
} from '@openvaa/app-shared';

/** The merge of one collection, its planner keys left as stored. */
function mergeOf<TItem extends InterchangeCategory | InterchangeQuestion>(collection: InterchangeCollection) {
  return (
    stored: TItem | undefined,
    item: CategoryPatch | QuestionPatch,
    paths: ReadonlyArray<ImportPathValue>,
    columns: Record<string, string>,
    options: { defaultLocale: string }
  ) => {
    const { merged, ...rest } = mergeItem(
      collection,
      stored,
      { item, paths, source: { columns } },
      { ...options, plannerKeys: QUESTION_PLANNER_KEYS }
    );
    return { merged: merged as Partial<TItem>, ...rest };
  };
}
const mergeCategory = mergeOf<InterchangeCategory>(QUESTION_CATEGORY_COLLECTION);
const mergeQuestion = mergeOf<InterchangeQuestion>(QUESTION_COLLECTION);

const OPTIONS = { defaultLocale: 'fi' };

function storedQuestion(fields: Partial<InterchangeQuestion> = {}): InterchangeQuestion {
  return { external_id: 'q1', type: 'text', category: 'c1', name: { fi: 'A', en: 'B' }, ...fields };
}

function patch(fields: Omit<QuestionPatch, 'external_id'> = {}): QuestionPatch {
  return { external_id: 'q1', ...fields };
}

function labelPath(choiceId: string, locale: string, value: string, column?: string): ImportPathValue {
  return {
    root: 'choices',
    choiceId,
    key: 'label',
    locale,
    path: [choiceId, 'label', locale],
    value,
    column: column ?? `choices.${choiceId}.label.${locale}`
  };
}

function objectPath(
  root: 'custom_data' | 'settings' | 'color',
  path: Array<string>,
  value: ImportPathValue['value']
): ImportPathValue {
  return { root, path, value, column: [root, ...path].join('.') };
}

const CHOICES: InterchangeQuestion['choices'] = [
  { id: '1', label: { fi: 'Yksi', en: 'One' }, normalizableValue: 1 },
  { id: '2', label: { fi: 'Kaksi', en: 'Two' }, normalizableValue: 2 }
];

describe('mergeQuestion: localized fields', () => {
  it('adds a locale and keeps the others', () => {
    const { merged, cleared } = mergeQuestion(storedQuestion(), patch({ name: { sv: 'C' } }), [], {}, OPTIONS);
    expect(merged.name).toEqual({ fi: 'A', en: 'B', sv: 'C' });
    expect(cleared).toEqual([]);
  });

  it('removes one locale with the clear token', () => {
    const stored = storedQuestion({ info: { fi: 'Tieto', sv: 'Info' } });
    const { merged, cleared } = mergeQuestion(stored, patch({ info: { sv: '#CLEAR' } }), [], {}, OPTIONS);
    expect(merged.info).toEqual({ fi: 'Tieto' });
    expect(cleared).toEqual(['info.sv']);
  });

  it('removes the whole value with the clear token', () => {
    const stored = storedQuestion({ info: { fi: 'Tieto' } });
    const { merged, cleared } = mergeQuestion(stored, patch({ info: '#CLEAR' }), [], {}, OPTIONS);
    expect(merged).not.toHaveProperty('info');
    expect(cleared).toEqual(['info']);
  });

  it('removes the value when its last locale is cleared', () => {
    const stored = storedQuestion({ short_name: { fi: 'L' } });
    const { merged } = mergeQuestion(stored, patch({ short_name: { fi: '#CLEAR' } }), [], {}, OPTIONS);
    expect(merged).not.toHaveProperty('short_name');
  });

  it('notes a locale clear over a stored-empty locale, with its column', () => {
    const stored = storedQuestion({ info: { fi: 'Tieto' } });
    const result = mergeQuestion(stored, patch({ info: { sv: '#CLEAR' } }), [], { 'info.sv': 'info.sv' }, OPTIONS);
    expect(result.merged.info).toEqual({ fi: 'Tieto' });
    expect(result.cleared).toEqual([]);
    expect(result.noticeCandidates).toEqual([
      { code: 'clearOnEmptyStored', ref: { at: 'locale', field: 'info', locale: 'sv' }, column: 'info.sv' }
    ]);
  });

  it('notes a whole-value clear over an absent stored value', () => {
    const result = mergeQuestion(storedQuestion(), patch({ color: '#CLEAR' }), [], {}, OPTIONS);
    expect(result.noticeCandidates).toEqual([{ code: 'clearOnEmptyStored', ref: { at: 'field', field: 'color' } }]);
  });

  it('never changes a value for an empty text or an absent key', () => {
    const stored = storedQuestion({ info: { fi: 'Tieto' } });
    const { merged } = mergeQuestion(stored, patch({ name: { fi: '' }, info: {} }), [], {}, OPTIONS);
    expect(merged).toEqual(stored);
  });
});

describe('mergeQuestion: custom_data and settings', () => {
  it('merges key by key so stored job keys survive', () => {
    const stored = storedQuestion({ custom_data: { infoSections: [{ title: 'x' }], job: 1 } });
    const { merged } = mergeQuestion(stored, patch({ custom_data: { note: 'x' } }), [], {}, OPTIONS);
    expect(merged.custom_data).toEqual({ infoSections: [{ title: 'x' }], job: 1, note: 'x' });
  });

  it('sets one nested value from a dotted path', () => {
    const stored = storedQuestion({ custom_data: { a: { b: 1, c: 3 } } });
    const { merged } = mergeQuestion(stored, patch(), [objectPath('custom_data', ['a', 'b'], 2)], {}, OPTIONS);
    expect(merged.custom_data).toEqual({ a: { b: 2, c: 3 } });
  });

  it('merges settings the same way', () => {
    const stored = storedQuestion({ type: 'number', settings: { min: 0, max: 10 } });
    const { merged } = mergeQuestion(
      stored,
      patch({ settings: { max: 5 } }),
      [objectPath('settings', ['step'], 1)],
      {},
      OPTIONS
    );
    expect(merged.settings).toEqual({ min: 0, max: 5, step: 1 });
  });

  it('keeps the stored object for an empty one', () => {
    const stored = storedQuestion({ custom_data: { job: 1 } });
    const { merged } = mergeQuestion(stored, patch({ custom_data: {} }), [], {}, OPTIONS);
    expect(merged.custom_data).toEqual({ job: 1 });
  });

  it.each(['__proto__', 'constructor', 'prototype'])('refuses the path segment %s', (segment) => {
    const stored = storedQuestion({ custom_data: { a: 1 } });
    const result = mergeQuestion(stored, patch(), [objectPath('custom_data', [segment, 'x'], 1)], {}, OPTIONS);
    expect(result.issues).toEqual([
      { code: 'invalid_value', path: ['custom_data', segment, 'x'], column: `custom_data.${segment}.x` }
    ]);
    expect(result.merged.custom_data).toEqual({ a: 1 });
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
});

describe('mergeQuestion: choices', () => {
  const stored = storedQuestion({ type: 'singleChoiceOrdinal', choices: CHOICES });

  it('takes ids, order and values from the cell and keeps each stored label', () => {
    const { merged } = mergeQuestion(
      stored,
      patch({ choices: [{ id: '2', normalizableValue: 5 }, { id: '1' }] }),
      [],
      {},
      OPTIONS
    );
    expect(merged.choices).toEqual([
      { id: '2', label: { fi: 'Kaksi', en: 'Two' }, normalizableValue: 5 },
      { id: '1', label: { fi: 'Yksi', en: 'One' }, normalizableValue: 1 }
    ]);
  });

  it('merges a cell label into the stored label per locale', () => {
    const { merged, cleared } = mergeQuestion(
      stored,
      patch({ choices: [{ id: '1', label: { fi: 'X', en: '#CLEAR' } }, { id: '2' }] }),
      [],
      {},
      OPTIONS
    );
    expect(merged.choices?.[0].label).toEqual({ fi: 'X' });
    expect(cleared).toEqual(['choices.1.label.en']);
  });

  it('sets one label locale from a dotted path', () => {
    const { merged } = mergeQuestion(stored, patch(), [labelPath('1', 'sv', 'Ett')], {}, OPTIONS);
    expect(merged.choices?.[0].label).toEqual({ fi: 'Yksi', en: 'One', sv: 'Ett' });
    expect(merged.choices?.[1]).toEqual(CHOICES[1]);
  });

  it('sets a dotted path on a choice the cell adds', () => {
    const { merged } = mergeQuestion(
      stored,
      patch({ choices: [{ id: '1' }, { id: '2' }, { id: '3', normalizableValue: 3 }] }),
      [labelPath('3', 'fi', 'Kolme')],
      {},
      OPTIONS
    );
    expect(merged.choices?.[2]).toEqual({ id: '3', label: { fi: 'Kolme' }, normalizableValue: 3 });
  });

  it('sets a value from a dotted path', () => {
    const value: ImportPathValue = {
      root: 'choices',
      choiceId: '2',
      key: 'normalizableValue',
      path: ['2', 'normalizableValue'],
      value: 7,
      column: 'choices.2.normalizableValue'
    };
    const { merged } = mergeQuestion(stored, patch(), [value], {}, OPTIONS);
    expect(merged.choices?.[1].normalizableValue).toBe(7);
  });

  it('refuses a dotted path for an id neither stored nor in the cell', () => {
    const { issues } = mergeQuestion(stored, patch(), [labelPath('9', 'fi', 'Yhdeksän')], {}, OPTIONS);
    expect(issues).toEqual([
      {
        code: 'unknown_choice_id',
        path: ['choices', '9', 'label', 'fi'],
        column: 'choices.9.label.fi',
        params: { id: '9' }
      }
    ]);
  });

  it('gives a new choice without any label an empty label', () => {
    const { merged } = mergeQuestion(
      stored,
      patch({ choices: [{ id: '1' }, { id: '2' }, { id: 'new' }] }),
      [],
      {},
      OPTIONS
    );
    expect(merged.choices?.[2]).toEqual({ id: 'new', label: {} });
  });

  it('keeps a plain-text stored label that the patch repeats in the default locale', () => {
    const plain = storedQuestion({
      type: 'singleChoiceCategorical',
      choices: [
        { id: 'a', label: 'Kyllä' },
        { id: 'b', label: 'Ei' }
      ]
    });
    const { merged } = mergeQuestion(plain, patch(), [labelPath('a', 'fi', 'Kyllä')], {}, OPTIONS);
    expect(merged.choices?.[0].label).toBe('Kyllä');
    const changed = mergeQuestion(plain, patch(), [labelPath('a', 'sv', 'Ja')], {}, OPTIONS);
    expect(changed.merged.choices?.[0].label).toEqual({ fi: 'Kyllä', sv: 'Ja' });
  });
});

describe('mergeQuestion: scalars', () => {
  it('removes a value with the clear token', () => {
    const stored = storedQuestion({ color: { normal: '#000' }, elections: ['e1'], allow_open: false });
    const { merged, cleared } = mergeQuestion(
      stored,
      patch({ color: '#CLEAR', elections: '#CLEAR', allow_open: '#CLEAR' }),
      [],
      {},
      OPTIONS
    );
    expect(merged).not.toHaveProperty('color');
    expect(merged).not.toHaveProperty('elections');
    expect(merged).not.toHaveProperty('allow_open');
    expect(cleared).toEqual(['color', 'elections', 'allow_open']);
  });

  it('replaces a value and sets one colour key from a dotted path', () => {
    const stored = storedQuestion({ color: { normal: '#000' } });
    const { merged } = mergeQuestion(
      stored,
      patch({ type: 'number', subtype: 'x', required: false }),
      [objectPath('color', ['dark'], '#fff')],
      {},
      OPTIONS
    );
    expect(merged).toMatchObject({
      type: 'number',
      subtype: 'x',
      required: false,
      color: { normal: '#000', dark: '#fff' }
    });
  });

  it('leaves draft and sort_order as stored', () => {
    const stored = storedQuestion({ draft: true, sort_order: 3 });
    const { merged } = mergeQuestion(stored, patch({ draft: false, sort_order: 9 }), [], {}, OPTIONS);
    expect(merged.draft).toBe(true);
    expect(merged.sort_order).toBe(3);
  });

  it('merges a missing stored item onto an empty base', () => {
    const { merged } = mergeQuestion(
      undefined,
      patch({ type: 'text', category: 'c1', name: { fi: 'Uusi', en: '' }, info: { fi: '#CLEAR' }, draft: false }),
      [],
      {},
      OPTIONS
    );
    expect(merged).toEqual({ external_id: 'q1', type: 'text', category: 'c1', name: { fi: 'Uusi' } });
  });
});

describe('mergeCategory', () => {
  const stored: InterchangeCategory = {
    external_id: 'c1',
    name: { fi: 'Talous' },
    category_type: 'opinion',
    custom_data: { job: 1 }
  };

  it('merges like a question', () => {
    const categoryPatch: CategoryPatch = { external_id: 'c1', name: { en: 'Economy' }, custom_data: { note: 'x' } };
    const { merged } = mergeCategory(stored, categoryPatch, [], {}, OPTIONS);
    expect(merged).toEqual({
      external_id: 'c1',
      name: { fi: 'Talous', en: 'Economy' },
      category_type: 'opinion',
      custom_data: { job: 1, note: 'x' }
    });
  });

  it('refuses a question-only dotted path', () => {
    const { issues } = mergeCategory(stored, { external_id: 'c1' }, [labelPath('1', 'fi', 'x')], {}, OPTIONS);
    expect(issues).toEqual([
      {
        code: 'cell_not_allowed_for_kind',
        path: ['choices', '1', 'label', 'fi'],
        column: 'choices.1.label.fi',
        params: { kind: 'category' }
      }
    ]);
  });
});

describe('mergeItem: choices declared by the columns of a workbook sheet', () => {
  const source = { columns: {}, place: { sheet: 'questions', row: 2 } };
  const paths = [labelPath('1', 'fi', 'Ei'), labelPath('1', 'en', 'No'), labelPath('2', 'fi', 'Kyllä')];
  const options = { ...OPTIONS, plannerKeys: QUESTION_PLANNER_KEYS };

  function choicesOf(
    stored: InterchangeQuestion | undefined,
    item: QuestionPatch,
    from: { columns: Record<string, string>; place?: typeof source.place } = source
  ) {
    return mergeItem(QUESTION_COLLECTION, stored, { item, paths, source: from }, options);
  }

  it('makes the choices in the order of the columns, and numbers those of a scale', () => {
    expect(choicesOf(undefined, patch({ type: 'singleChoiceOrdinal' })).merged.choices).toEqual([
      { id: '1', label: { fi: 'Ei', en: 'No' }, normalizableValue: 1 },
      { id: '2', label: { fi: 'Kyllä' }, normalizableValue: 2 }
    ]);
    expect(choicesOf(undefined, patch({ type: 'singleChoiceCategorical' })).merged.choices).toEqual([
      { id: '1', label: { fi: 'Ei', en: 'No' } },
      { id: '2', label: { fi: 'Kyllä' } }
    ]);
  });

  it('keeps the values a stored scale has', () => {
    const stored = storedQuestion({
      type: 'singleChoiceOrdinal',
      choices: [
        { id: '1', label: { fi: 'E' }, normalizableValue: 10 },
        { id: '2', label: { fi: 'K' }, normalizableValue: 20 }
      ]
    });
    expect(choicesOf(stored, patch()).merged.choices).toMatchObject([
      { normalizableValue: 10 },
      { normalizableValue: 20 }
    ]);
    expect(stored.choices).toHaveLength(2);
  });

  it('refuses an unknown choice in any other table', () => {
    const { issues } = choicesOf(undefined, patch({ type: 'singleChoiceCategorical' }), { columns: {} });
    expect(issues.map(({ code }) => code)).toContain('unknown_choice_id');
  });
});
