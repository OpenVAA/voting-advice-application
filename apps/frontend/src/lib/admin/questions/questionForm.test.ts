import { describe, expect, it } from 'vitest';
import { CHOICE_ID_PATTERN } from './choiceId';
import {
  applyCustomDataPatch,
  changedQuestionFields,
  customDataPatch,
  MAX_CHOICES,
  newQuestionFields,
  readQuestionForm,
  rowToFormModel,
  TYPE_SETTING_KEYS,
  validateQuestionModel
} from './questionForm';
import type { AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { QuestionFormError, QuestionFormModel, QuestionFormOptions } from './questionForm';

const LOCALES = ['en', 'fi'] as const;
const CATEGORY_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_CATEGORY_ID = '23232323-2323-4323-8323-232323232323';
const ELECTION_ID = '44444444-4444-4444-8444-444444444444';
const OTHER_ELECTION_ID = '45454545-4545-4545-8545-454545454545';
const CONSTITUENCY_ID = '66666666-6666-4666-8666-666666666666';
const FOREIGN_ID = '99999999-9999-4999-8999-999999999999';
const VERSION = '2026-12-14T10:00:00.123456+00:00';

const OPTIONS: QuestionFormOptions = {
  locales: LOCALES,
  categoryIds: [CATEGORY_ID, OTHER_CATEGORY_ID],
  scope: {
    elections: [{ id: ELECTION_ID }, { id: OTHER_ELECTION_ID }],
    constituencies: [{ id: CONSTITUENCY_ID }]
  }
};

type Entries = Record<string, string | Array<string>>;

/** A form with the given entries; a list value adds one entry per item, as a checkbox group posts. */
function formOf(entries: Entries): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(entries))
    for (const item of Array.isArray(value) ? value : [value]) form.append(key, item);
  return form;
}

/** The entries every question form posts: names in both locales, a category, a type and the two checkboxes checked. */
function baseEntries(type: string, overrides: Entries = {}): Entries {
  return {
    'name.en': 'Taxes',
    'name.fi': 'Verot',
    'short_name.en': 'Tax',
    'short_name.fi': 'Vero',
    'info.en': '',
    'info.fi': '',
    type,
    category_id: CATEGORY_ID,
    allowOpen: 'on',
    required: 'on',
    ...overrides
  };
}

/** A posted choice: its order entry and its inputs. */
type PostedChoice = { key: string; id: string | number; en?: string; fi?: string; value?: string };

/** The entries of a choice list: the hidden order and one label per locale and value per choice. */
function choiceEntries(choices: Array<PostedChoice>): Entries {
  const entries: Entries = { 'choices.order': JSON.stringify(choices.map(({ key, id }) => ({ key, id }))) };
  for (const choice of choices) {
    entries[`choices.${choice.key}.label.en`] = choice.en ?? `Choice ${choice.key}`;
    entries[`choices.${choice.key}.label.fi`] = choice.fi ?? `Vaihtoehto ${choice.key}`;
    if (choice.value !== undefined) entries[`choices.${choice.key}.value`] = choice.value;
  }
  return entries;
}

/** A posted form of a type. */
function formFor(type: string, overrides: Entries = {}): FormData {
  return formOf(baseEntries(type, overrides));
}

/** The ordinal choices `c0…` with the given values. */
function ordinalChoices(values: Array<string>): Entries {
  return choiceEntries(values.map((value, i) => ({ key: `c${i}`, id: `choice-00000${i}`, value })));
}

/** The categorical choices `c0…` of a given count. */
function categoricalChoices(count: number): Entries {
  return choiceEntries(Array.from({ length: count }, (_, i) => ({ key: `c${i}`, id: `choice-00000${i}` })));
}

type ParsedForm =
  | { type: 'ok'; model: QuestionFormModel }
  | { type: 'invalid'; errors: Array<QuestionFormError>; values: QuestionFormModel }
  | { type: 'malformed' };

/** Read and check a form as its page and the Command do. */
function parsed(form: FormData): ParsedForm {
  const model = readQuestionForm(form, LOCALES);
  if (!model) return { type: 'malformed' };
  const errors = validateQuestionModel(model, OPTIONS);
  return errors.length > 0 ? { type: 'invalid', errors, values: model } : { type: 'ok', model };
}

/** The errors of a parse, as field and code pairs with their params. */
function errorsOf(form: FormData): Array<{ field: string; code: string; params?: Record<string, string | number> }> {
  const result = parsed(form);
  if (result.type === 'malformed') throw new Error('malformed');
  return result.type === 'invalid' ? result.errors : [];
}

/** The model of a form that reads. */
function modelOf(form: FormData): QuestionFormModel {
  const model = readQuestionForm(form, LOCALES);
  if (!model) throw new Error('malformed');
  return model;
}

function storedRow(overrides: Partial<AdminQuestionEditorRow> = {}): AdminQuestionEditorRow {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    external_id: 'question-abcdefghij',
    name: { en: 'Taxes', fi: 'Verot' },
    short_name: { en: 'Tax', fi: 'Vero' },
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: 1,
    draft: false,
    updated_at: VERSION,
    category_id: CATEGORY_ID,
    type: 'text',
    choices: null,
    custom_data: null,
    allow_open: true,
    required: true,
    ...overrides
  };
}

/** A stored ordinal question with numeric-looking ids, unknown keys and plain or localized labels. */
function storedOrdinal(overrides: Partial<AdminQuestionEditorRow> = {}): AdminQuestionEditorRow {
  return storedRow({
    type: 'singleChoiceOrdinal',
    choices: [
      {
        id: '1',
        label: { en: 'Disagree', fi: 'Eri mieltä', sv: 'Av annan åsikt' },
        normalizableValue: 1,
        color: 'red'
      },
      { id: '2', label: 'Neutral', normalizableValue: 2 },
      { id: 'a.b', label: { en: 'Agree', fi: 'Samaa mieltä' }, normalizableValue: 3, color: 'green' }
    ],
    ...overrides
  });
}

/** The form an unchanged stored ordinal question posts, in the given display order. */
function ordinalFormOf(order: Array<number> = [0, 1, 2], overrides: Entries = {}): FormData {
  const posted: Array<PostedChoice> = [
    { key: 'c0', id: '1', en: 'Disagree', fi: 'Eri mieltä', value: '1' },
    { key: 'c1', id: '2', en: 'Neutral', fi: '', value: '2' },
    { key: 'c2', id: 'a.b', en: 'Agree', fi: 'Samaa mieltä', value: '3' }
  ];
  return formFor('singleChoiceOrdinal', {
    ...choiceEntries(order.map((i) => posted[i])),
    ...overrides
  });
}

describe('readQuestionForm', () => {
  it('reads a text question: trimmed localized texts and the type settings', () => {
    const model = modelOf(
      formFor('text', { 'name.en': '  Taxes  ', 'settings.longText': 'on', 'settings.maxlength': ' 300 ' })
    );
    expect(model.name).toEqual({ en: 'Taxes', fi: 'Verot' });
    expect(model.short_name).toEqual({ en: 'Tax', fi: 'Vero' });
    expect(model.info).toEqual({ en: '', fi: '' });
    expect(model.type).toBe('text');
    expect(model.settings).toEqual({ longText: true, maxlength: '300' });
    expect(model.allowOpen).toBe(true);
    expect(model.required).toBe(true);
  });

  it('reads an unchecked checkbox as false', () => {
    const form = formFor('text');
    form.delete('allowOpen');
    form.delete('required');
    const model = modelOf(form);
    expect(model.allowOpen).toBe(false);
    expect(model.required).toBe(false);
    expect(model.settings.longText).toBe(false);
  });

  it('keeps a numeric-looking choice id and one with a dot unchanged', () => {
    const model = modelOf(ordinalFormOf());
    expect(model.choices.map((choice) => choice.id)).toEqual(['1', '2', 'a.b']);
    expect(model.choices[0]).toEqual({ key: 'c0', id: '1', label: { en: 'Disagree', fi: 'Eri mieltä' }, value: '1' });
  });

  it('reads the scope lists, null when nothing is checked', () => {
    const model = modelOf(formFor('text', { election_ids: [ELECTION_ID, ELECTION_ID], entity_type: ['candidate'] }));
    expect(model.election_ids).toEqual([ELECTION_ID]);
    expect(model.constituency_ids).toBeNull();
    expect(model.entity_type).toEqual(['candidate']);
  });

  it('is malformed when a choice id is a number', () => {
    const form = formFor(
      'singleChoiceCategorical',
      choiceEntries([
        { key: 'c0', id: 1 },
        { key: 'c1', id: 'b' }
      ])
    );
    expect(parsed(form)).toEqual({ type: 'malformed' });
  });

  it('is malformed when the choice order is not JSON', () => {
    expect(parsed(formFor('singleChoiceCategorical', { 'choices.order': '[{' }))).toEqual({ type: 'malformed' });
  });

  it('is malformed when two choices share an id', () => {
    const form = formFor(
      'singleChoiceCategorical',
      choiceEntries([
        { key: 'c0', id: 'x' },
        { key: 'c1', id: 'x' }
      ])
    );
    expect(parsed(form)).toEqual({ type: 'malformed' });
  });

  it('is malformed when two choices share a key', () => {
    const form = formFor('singleChoiceCategorical', {
      'choices.order': JSON.stringify([
        { key: 'c0', id: 'x' },
        { key: 'c0', id: 'y' }
      ])
    });
    expect(parsed(form)).toEqual({ type: 'malformed' });
  });

  it('is malformed when a label input names a key not in the order', () => {
    const form = formFor('singleChoiceCategorical', { ...categoricalChoices(2), 'choices.c9.label.en': 'Stray' });
    expect(parsed(form)).toEqual({ type: 'malformed' });
  });
});

describe('validateQuestionModel', () => {
  it('accepts a complete text question', () => {
    expect(parsed(formFor('text')).type).toBe('ok');
  });

  it('refuses a name missing in the default locale', () => {
    expect(errorsOf(formFor('text', { 'name.en': ' ' }))).toEqual([
      { field: 'name', code: 'nameMissing', params: { language: 'en' } }
    ]);
  });

  it('refuses a name over 200 and a description over 5000 characters', () => {
    expect(errorsOf(formFor('text', { 'name.fi': 'x'.repeat(201), 'info.en': 'x'.repeat(5001) }))).toEqual([
      { field: 'name', code: 'tooLong', params: { max: 200 } },
      { field: 'info', code: 'tooLong', params: { max: 5000 } }
    ]);
  });

  it('refuses a missing type', () => {
    expect(errorsOf(formFor(''))).toEqual([{ field: 'type', code: 'typeMissing' }]);
  });

  it('refuses a missing or foreign category', () => {
    expect(errorsOf(formFor('text', { category_id: '' }))).toEqual([{ field: 'category_id', code: 'categoryMissing' }]);
    expect(errorsOf(formFor('text', { category_id: FOREIGN_ID }))).toEqual([
      { field: 'category_id', code: 'categoryMissing' }
    ]);
  });

  it('refuses an election outside the project', () => {
    expect(errorsOf(formFor('text', { election_ids: [ELECTION_ID, FOREIGN_ID] }))).toEqual([
      { field: 'scope', code: 'unknownScope' }
    ]);
  });

  it('refuses a choice question with fewer than two choices', () => {
    expect(errorsOf(formFor('singleChoiceCategorical', categoricalChoices(1)))).toEqual([
      { field: 'choices', code: 'choicesTooFew' }
    ]);
  });

  it('refuses a choice question with more than the most choices', () => {
    expect(errorsOf(formFor('singleChoiceCategorical', categoricalChoices(MAX_CHOICES)))).toEqual([]);
    expect(errorsOf(formFor('singleChoiceCategorical', categoricalChoices(MAX_CHOICES + 1)))).toEqual([
      { field: 'choices', code: 'choicesTooMany', params: { max: MAX_CHOICES } }
    ]);
  });

  it('refuses a choice label over 200 characters in any locale', () => {
    const form = formFor('singleChoiceCategorical', {
      ...categoricalChoices(2),
      'choices.c1.label.fi': 'x'.repeat(201)
    });
    expect(errorsOf(form)).toEqual([{ field: 'choice:c1:label', code: 'tooLong', params: { max: 200 } }]);
  });

  it('refuses a choice label missing in the default locale', () => {
    const form = formFor('singleChoiceCategorical', {
      ...categoricalChoices(3),
      'choices.c1.label.en': ''
    });
    expect(errorsOf(form)).toEqual([
      { field: 'choice:c1:label', code: 'choiceLabelMissing', params: { position: 2, language: 'en' } }
    ]);
  });

  it('refuses an ordinal value that is empty or not a number', () => {
    expect(errorsOf(formFor('singleChoiceOrdinal', ordinalChoices(['1', '', 'x'])))).toEqual([
      { field: 'choice:c1:value', code: 'choiceValueMissing', params: { position: 2 } },
      { field: 'choice:c2:value', code: 'choiceValueMissing', params: { position: 3 } }
    ]);
  });

  it('refuses an ordinal scale whose values are all equal', () => {
    expect(errorsOf(formFor('singleChoiceOrdinal', ordinalChoices(['1', '1', '1'])))).toEqual([
      { field: 'choices', code: 'scaleFlat' }
    ]);
  });

  it.each([
    ['repeats a value', ['1', '2', '2']],
    ['turns back', ['1', '3', '2']]
  ])('refuses an ordinal scale that %s', (_, values) => {
    expect(errorsOf(formFor('singleChoiceOrdinal', ordinalChoices(values)))).toEqual([
      { field: 'choices', code: 'scaleNotMonotonic' }
    ]);
  });

  it('accepts an ordinal scale that falls', () => {
    expect(errorsOf(formFor('singleChoiceOrdinal', ordinalChoices(['3', '2.5', '-1'])))).toEqual([]);
  });

  it('refuses a number question whose lowest equals its highest value', () => {
    expect(errorsOf(formFor('number', { 'settings.min': '5', 'settings.max': '5' }))).toEqual([
      { field: 'settings:min', code: 'rangeEmpty' }
    ]);
  });

  it('refuses a number question whose lowest is above its highest value', () => {
    expect(errorsOf(formFor('number', { 'settings.min': '6', 'settings.max': '5' }))).toEqual([
      { field: 'settings:min', code: 'minAboveMax' }
    ]);
  });

  it('accepts a number question with only one bound', () => {
    expect(errorsOf(formFor('number', { 'settings.min': '-2.5', 'settings.max': '' }))).toEqual([]);
  });

  it('refuses a text maximum length below 1 or not whole', () => {
    expect(errorsOf(formFor('text', { 'settings.maxlength': '0' }))).toEqual([
      { field: 'settings:maxlength', code: 'atLeast', params: { min: 1 } }
    ]);
    expect(errorsOf(formFor('text', { 'settings.maxlength': '2.5' }))).toEqual([
      { field: 'settings:maxlength', code: 'wholeNumber' }
    ]);
  });

  it('takes an image upload limit from 1 MiB to 20 MiB, whole', () => {
    expect(errorsOf(formFor('image', { 'settings.maxUploadBytes': '' }))).toEqual([]);
    expect(errorsOf(formFor('image', { 'settings.maxUploadBytes': '20971520' }))).toEqual([]);
    expect(errorsOf(formFor('image', { 'settings.maxUploadBytes': '20971521' }))).toEqual([
      { field: 'settings:maxUploadBytes', code: 'atMost', params: { max: 20971520 } }
    ]);
    expect(errorsOf(formFor('image', { 'settings.maxUploadBytes': '1048576' }))).toEqual([]);
    expect(errorsOf(formFor('image', { 'settings.maxUploadBytes': '1048575' }))).toEqual([
      { field: 'settings:maxUploadBytes', code: 'atLeast', params: { min: 1048576 } }
    ]);
    expect(errorsOf(formFor('image', { 'settings.maxUploadBytes': '1.5' }))).toEqual([
      { field: 'settings:maxUploadBytes', code: 'wholeNumber' }
    ]);
  });

  it('refuses a multiple text question whose fewest rows exceed its most rows', () => {
    expect(errorsOf(formFor('multipleText', { 'settings.minItems': '3', 'settings.maxItems': '2' }))).toEqual([
      { field: 'settings:minItems', code: 'minAboveMax' }
    ]);
  });

  it('refuses multiple choice bounds below their minimums', () => {
    const form = formFor('multipleChoiceCategorical', {
      ...categoricalChoices(3),
      'settings.minSelections': '-1',
      'settings.maxSelections': '0'
    });
    expect(errorsOf(form)).toEqual([
      { field: 'settings:minSelections', code: 'atLeast', params: { min: 0 } },
      { field: 'settings:maxSelections', code: 'atLeast', params: { min: 1 } }
    ]);
  });

  it('refuses a ranking bound above the number of choices', () => {
    const form = formFor('preferenceOrder', { ...categoricalChoices(3), 'settings.maxSelections': '4' });
    expect(errorsOf(form)).toEqual([{ field: 'settings:maxSelections', code: 'atMost', params: { max: 3 } }]);
  });

  it('refuses ranking bounds whose fewest exceed the most', () => {
    const form = formFor('preferenceOrder', {
      ...categoricalChoices(3),
      'settings.minSelections': '3',
      'settings.maxSelections': '2'
    });
    expect(errorsOf(form)).toEqual([{ field: 'settings:minSelections', code: 'minAboveMax' }]);
  });

  it('validates a model directly', () => {
    const model = rowToFormModel(null, { locales: LOCALES, category_id: CATEGORY_ID });
    expect(validateQuestionModel(model, OPTIONS)).toEqual([
      { field: 'name', code: 'nameMissing', params: { language: 'en' } },
      { field: 'type', code: 'typeMissing' }
    ]);
  });
});

describe('rowToFormModel', () => {
  it('gives a new question empty texts, no type, the preselected category and both checkboxes on', () => {
    expect(rowToFormModel(null, { locales: LOCALES, category_id: CATEGORY_ID })).toEqual({
      name: { en: '', fi: '' },
      short_name: { en: '', fi: '' },
      info: { en: '', fi: '' },
      type: '',
      category_id: CATEGORY_ID,
      choices: [],
      settings: {},
      allowOpen: true,
      required: true,
      election_ids: null,
      constituency_ids: null,
      entity_type: null
    });
  });

  it('lets a stored allowOpen override win over the column (allowOpen override)', () => {
    const row = storedRow({ custom_data: { allowOpen: false }, allow_open: true });
    expect(rowToFormModel(row, { locales: LOCALES }).allowOpen).toBe(false);
  });

  it('keys the stored choices c0… and keeps each id as stored', () => {
    const model = rowToFormModel(storedOrdinal(), { locales: LOCALES });
    expect(model.choices).toEqual([
      { key: 'c0', id: '1', label: { en: 'Disagree', fi: 'Eri mieltä' }, value: '1' },
      { key: 'c1', id: '2', label: { en: 'Neutral', fi: '' }, value: '2' },
      { key: 'c2', id: 'a.b', label: { en: 'Agree', fi: 'Samaa mieltä' }, value: '3' }
    ]);
  });

  it('reads the settings of its type from custom_data', () => {
    const row = storedRow({ type: 'text', custom_data: { longText: true, maxlength: 300, min: 1 } });
    expect(rowToFormModel(row, { locales: LOCALES }).settings).toEqual({
      longText: true,
      maxlength: '300'
    });
  });
});

describe('changedQuestionFields', () => {
  it('merges an edited locale over the stored ones and changes nothing else', () => {
    const row = storedRow({ name: { en: 'Taxes', fi: 'Verot', sv: 'Skatter' } });
    expect(changedQuestionFields(row, modelOf(formFor('text', { 'name.fi': 'Verotus' })), LOCALES)).toEqual({
      name: { en: 'Taxes', fi: 'Verotus', sv: 'Skatter' }
    });
  });

  it('sends no choices when they are unchanged', () => {
    expect(changedQuestionFields(storedOrdinal(), modelOf(ordinalFormOf()), LOCALES)).toEqual({});
  });

  it('moves choices keeping every id, value and unknown choice key', () => {
    const changes = changedQuestionFields(storedOrdinal(), modelOf(ordinalFormOf([2, 0, 1])), LOCALES);
    expect(changes).toEqual({
      choices: [
        { id: 'a.b', label: { en: 'Agree', fi: 'Samaa mieltä' }, normalizableValue: 3, color: 'green' },
        {
          id: '1',
          label: { en: 'Disagree', fi: 'Eri mieltä', sv: 'Av annan åsikt' },
          normalizableValue: 1,
          color: 'red'
        },
        { id: '2', label: 'Neutral', normalizableValue: 2 }
      ]
    });
  });

  it('relabels a choice in one locale keeping its other locales', () => {
    const row = storedOrdinal();
    const form = ordinalFormOf();
    form.set('choices.c0.label.fi', 'Täysin eri mieltä');
    const choices = changedQuestionFields(row, modelOf(form), LOCALES).choices;
    expect(choices?.[0].label).toEqual({ en: 'Disagree', fi: 'Täysin eri mieltä', sv: 'Av annan åsikt' });
    expect(choices?.[1].label).toBe('Neutral');
  });

  it('keeps the stored value of a choice of a non-ordinal question', () => {
    const row = storedRow({
      type: 'singleChoiceCategorical',
      choices: [
        { id: 'x', label: { en: 'X' }, normalizableValue: 7 },
        { id: 'y', label: { en: 'Y' } }
      ]
    });
    const form = formFor(
      'singleChoiceCategorical',
      choiceEntries([
        { key: 'c0', id: 'y', en: 'Y', fi: '' },
        { key: 'c1', id: 'x', en: 'X', fi: '' }
      ])
    );
    expect(changedQuestionFields(row, modelOf(form), LOCALES).choices).toEqual([
      { id: 'y', label: { en: 'Y' } },
      { id: 'x', label: { en: 'X' }, normalizableValue: 7 }
    ]);
  });

  it('adds a new choice with its string id and value', () => {
    const form = ordinalFormOf([0, 1, 2], {});
    const order = JSON.parse(form.get('choices.order') as string) as Array<unknown>;
    form.set('choices.order', JSON.stringify([...order, { key: 'c3', id: 'choice-abc123' }]));
    form.set('choices.c3.label.en', 'Strongly agree');
    form.set('choices.c3.label.fi', '');
    form.set('choices.c3.value', '4');
    const choices = changedQuestionFields(storedOrdinal(), modelOf(form), LOCALES).choices;
    expect(choices?.[3]).toEqual({ id: 'choice-abc123', label: { en: 'Strongly agree' }, normalizableValue: 4 });
  });

  it('on a type switch from number to text writes the type and swaps the settings (type switch)', () => {
    const row = storedRow({ type: 'number', custom_data: { min: 0, max: 10, hero: 'x' } });
    const model = modelOf(formFor('text', { 'settings.longText': 'on', 'settings.maxlength': '50' }));
    expect(changedQuestionFields(row, model, LOCALES)).toEqual({
      type: 'text',
      custom_data: { hero: 'x', longText: true, maxlength: 50 }
    });
  });

  it('on a type switch from a choice type to boolean clears the choices (type switch)', () => {
    const row = storedRow({
      type: 'singleChoiceCategorical',
      choices: [
        { id: 'x', label: { en: 'X' } },
        { id: 'y', label: { en: 'Y' } }
      ]
    });
    expect(changedQuestionFields(row, modelOf(formFor('boolean')), LOCALES)).toEqual({
      type: 'boolean',
      choices: null
    });
  });

  it('keeps job and editorial custom_data keys when a setting is cleared (job key kept)', () => {
    const row = storedRow({
      type: 'number',
      custom_data: { min: 0, max: 10, infoSections: { en: ['a'] }, terms: [{ id: 't' }], hero: { emoji: 'x' } }
    });
    const model = modelOf(formFor('number', { 'settings.min': '0', 'settings.max': '' }));
    expect(changedQuestionFields(row, model, LOCALES)).toEqual({
      custom_data: { min: 0, infoSections: { en: ['a'] }, terms: [{ id: 't' }], hero: { emoji: 'x' } }
    });
  });

  it('writes the column and a stored allowOpen override equal (allowOpen override)', () => {
    const form = formFor('text');
    form.delete('allowOpen');
    const withKey = storedRow({ custom_data: { allowOpen: true, terms: [] } });
    expect(changedQuestionFields(withKey, modelOf(form), LOCALES)).toEqual({
      allow_open: false,
      custom_data: { allowOpen: false, terms: [] }
    });
    expect(changedQuestionFields(storedRow(), modelOf(form), LOCALES)).toEqual({ allow_open: false });
  });

  it('writes nothing when the flag equals a stored override that differs from the column', () => {
    const row = storedRow({ type: 'text', allow_open: false, custom_data: { allowOpen: true } });
    expect(changedQuestionFields(row, modelOf(formFor('text')), LOCALES)).toEqual({});
  });

  it('sends no scope change for null against nothing checked or the same ids in another order', () => {
    const row = storedRow({ constituency_ids: [CONSTITUENCY_ID], election_ids: [ELECTION_ID, OTHER_ELECTION_ID] });
    const model = modelOf(
      formFor('text', { constituency_ids: CONSTITUENCY_ID, election_ids: [OTHER_ELECTION_ID, ELECTION_ID] })
    );
    expect(changedQuestionFields(row, model, LOCALES)).toEqual({});
    expect(changedQuestionFields(storedRow({ election_ids: null }), modelOf(formFor('text')), LOCALES)).toEqual({});
  });

  it('keeps a stored entity type the form does not offer', () => {
    const row = storedRow({ entity_type: ['alliance', 'candidate'] });
    const model = modelOf(formFor('text', { entity_type: ['candidate', 'organization'] }));
    expect(changedQuestionFields(row, model, LOCALES)).toEqual({
      entity_type: ['candidate', 'organization', 'alliance']
    });
  });
});

describe('newQuestionFields', () => {
  it('writes a new ordinal question with string ids and no custom_data when no setting is set', () => {
    const model = modelOf(formFor('singleChoiceOrdinal', ordinalChoices(['1', '2'])));
    expect(newQuestionFields(model, LOCALES)).toEqual({
      name: { en: 'Taxes', fi: 'Verot' },
      short_name: { en: 'Tax', fi: 'Vero' },
      info: null,
      type: 'singleChoiceOrdinal',
      category_id: CATEGORY_ID,
      choices: [
        { id: 'choice-000000', label: { en: 'Choice c0', fi: 'Vaihtoehto c0' }, normalizableValue: 1 },
        { id: 'choice-000001', label: { en: 'Choice c1', fi: 'Vaihtoehto c1' }, normalizableValue: 2 }
      ],
      election_ids: null,
      constituency_ids: null,
      entity_type: null,
      allow_open: true,
      required: true
    });
  });

  it('generates the id of a new choice whose posted id is not of the generated shape', () => {
    const model = modelOf(
      formFor(
        'singleChoiceCategorical',
        choiceEntries([
          { key: 'c0', id: 'choice-abc123' },
          { key: 'c1', id: 'x'.repeat(500) },
          { key: 'c2', id: '7' }
        ])
      )
    );
    const ids = (newQuestionFields(model, LOCALES).choices ?? []).map(({ id }) => id);
    expect(ids[0]).toBe('choice-abc123');
    expect(ids[1]).toMatch(CHOICE_ID_PATTERN);
    expect(ids[2]).toMatch(CHOICE_ID_PATTERN);
    expect(new Set(ids).size).toBe(3);
  });

  it('writes the set settings into custom_data', () => {
    const model = modelOf(formFor('text', { 'settings.maxlength': '80' }));
    expect(newQuestionFields(model, LOCALES).custom_data).toEqual({ maxlength: 80 });
  });
});

describe('customDataPatch and applyCustomDataPatch', () => {
  it('owns the keys of the new and the former type and a stored allowOpen', () => {
    const row = storedRow({ type: 'number', custom_data: { min: 1, allowOpen: true } });
    const model = modelOf(formFor('multipleText', { 'settings.minItems': '2', 'settings.maxItems': '' }));
    expect(customDataPatch(row, model)).toEqual({
      set: { minItems: 2, allowOpen: true },
      remove: ['maxItems', 'min', 'max']
    });
  });

  it('applies a patch over the stored object, keeping every key it does not own', () => {
    expect(applyCustomDataPatch({ a: 1, min: 2 }, { set: { max: 3 }, remove: ['min'] })).toEqual({ a: 1, max: 3 });
    expect(applyCustomDataPatch(null, { set: {}, remove: ['min'] })).toBeNull();
  });

  it('lists the setting keys of every type', () => {
    expect(TYPE_SETTING_KEYS.preferenceOrder).toEqual(['minSelections', 'maxSelections']);
    expect(TYPE_SETTING_KEYS.boolean).toEqual([]);
  });
});
