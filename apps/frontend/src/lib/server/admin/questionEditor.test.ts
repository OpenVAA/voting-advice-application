/**
 * The question editor's server logic against a mocked writer: the load in both modes, a save that re-parses the post, refuses a stale version with the current row and counts, refuses a change that would leave a published question not ready, asks again when a semantic change meets answers, keeps every `custom_data` key it does not own, places a moved question last in its new category and answers every writer outcome as a code; and a create that passes only the form's columns.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createQuestionFromForm, loadQuestionEditor, saveQuestionEdit } from './questionEditor';
import type { AdminQuestionCategoryRow, AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { QuestionEditorWriter } from './questionEditor';

const QUESTION_ID = '22222222-2222-4222-8222-222222222222';
const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_CATEGORY_ID = '12121212-1212-4212-8212-121212121212';
const INFO_CATEGORY_ID = '13131313-1313-4313-8313-131313131313';
const FOREIGN_CATEGORY_ID = '99999999-9999-4999-8999-999999999999';
const NEW_QUESTION_ID = '33333333-3333-4333-8333-333333333333';
const ELECTION_ID = '44444444-4444-4444-8444-444444444444';
const CONSTITUENCY_ID = '66666666-6666-4666-8666-666666666666';
const VERSION = '2026-12-14T10:00:00.123456+00:00';
const NEW_VERSION = '2026-12-14T10:00:00.123457+00:00';
const LOCALES = ['en', 'fi'];
const SCOPE = { elections: [{ id: ELECTION_ID }], constituencies: [{ id: CONSTITUENCY_ID }] };
const INFO_SECTIONS = [{ title: { en: 'Background' }, content: { en: 'Kept by a job.' } }];

type Entries = Record<string, string | Array<string>>;

function category(id: string, category_type: 'opinion' | 'info', sort_order: number): AdminQuestionCategoryRow {
  return {
    id,
    external_id: `category-${sort_order}`,
    name: { en: `Category ${sort_order}` },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order,
    draft: false,
    updated_at: VERSION,
    category_type
  };
}

const CATEGORIES = [
  category(CATEGORY_ID, 'opinion', 0),
  category(OTHER_CATEGORY_ID, 'opinion', 1),
  category(INFO_CATEGORY_ID, 'info', 2)
];

function storedRow(overrides: Partial<AdminQuestionEditorRow> = {}): AdminQuestionEditorRow {
  return {
    id: QUESTION_ID,
    external_id: 'question-abcdefghij',
    name: { en: 'Taxes', fi: 'Verot' },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: 3,
    draft: false,
    updated_at: VERSION,
    category_id: CATEGORY_ID,
    type: 'number',
    choices: null,
    custom_data: { infoSections: INFO_SECTIONS, min: 0, max: 5 },
    allow_open: null,
    required: null,
    ...overrides
  };
}

function storedText(): AdminQuestionEditorRow {
  return storedRow({ type: 'text', custom_data: null });
}

function storedOrdinal(): AdminQuestionEditorRow {
  return storedRow({
    type: 'singleChoiceOrdinal',
    custom_data: null,
    choices: [
      { id: 'choice-000000', label: { en: 'No', fi: 'Ei' }, normalizableValue: 1 },
      { id: 'choice-000001', label: { en: 'Maybe', fi: 'Ehkä' }, normalizableValue: 2 },
      { id: 'choice-000002', label: { en: 'Yes', fi: 'Kyllä' }, normalizableValue: 3 }
    ]
  });
}

/** The ordinal question with its middle choice's label stored in the default locale only. */
function storedOrdinalMissingFi(): AdminQuestionEditorRow {
  const row = storedOrdinal();
  row.choices![1] = { id: 'choice-000001', label: { en: 'Maybe' }, normalizableValue: 2 };
  return row;
}

function formOf(entries: Entries): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(entries))
    for (const item of Array.isArray(value) ? value : [value]) form.append(key, item);
  return form;
}

/** The entries every form of the stored question posts. */
function baseEntries(type: string, overrides: Entries = {}): Entries {
  return {
    expectedVersion: VERSION,
    'name.en': 'Taxes',
    'name.fi': 'Verot',
    'short_name.en': '',
    'short_name.fi': '',
    'info.en': '',
    'info.fi': '',
    type,
    category_id: CATEGORY_ID,
    allowOpen: 'on',
    required: 'on',
    ...overrides
  };
}

/** The number question's form, its stored bounds posted unchanged unless overridden. */
function numberForm(overrides: Entries = {}): FormData {
  return formOf(baseEntries('number', { 'settings.min': '0', 'settings.max': '5', ...overrides }));
}

function textForm(overrides: Entries = {}): FormData {
  return formOf(baseEntries('text', { 'settings.maxlength': '', ...overrides }));
}

/** The ordinal question's form with the given values of its three choices. */
function ordinalForm(values: Array<string> = ['1', '2', '3'], overrides: Entries = {}): FormData {
  const labels = [
    ['No', 'Ei'],
    ['Maybe', 'Ehkä'],
    ['Yes', 'Kyllä']
  ];
  const entries: Entries = {
    'choices.order': JSON.stringify(labels.map((_, i) => ({ key: `c${i}`, id: `choice-00000${i}` })))
  };
  labels.forEach(([en, fi], i) => {
    entries[`choices.c${i}.label.en`] = en;
    entries[`choices.c${i}.label.fi`] = fi;
    entries[`choices.c${i}.value`] = values[i];
  });
  return formOf(baseEntries('singleChoiceOrdinal', { ...entries, ...overrides }));
}

/** A new multiple-choice question's form. */
function multipleChoiceForm(overrides: Entries = {}): FormData {
  const entries: Entries = {
    'choices.order': JSON.stringify([
      { key: 'c0', id: 'choice-aaaaaa' },
      { key: 'c1', id: 'choice-bbbbbb' }
    ]),
    'choices.c0.label.en': 'Bus',
    'choices.c0.label.fi': 'Bussi',
    'choices.c1.label.en': 'Train',
    'choices.c1.label.fi': 'Juna',
    'settings.minSelections': '',
    'settings.maxSelections': '2'
  };
  const form = formOf(baseEntries('multipleChoiceCategorical', { ...entries, ...overrides }));
  form.delete('expectedVersion');
  return form;
}

function countsOf(candidates: number, organizations: number) {
  return { type: 'success' as const, counts: new Map([[QUESTION_ID, { candidates, organizations }]]) };
}

const writer = {
  getQuestion: vi.fn<QuestionEditorWriter['getQuestion']>(),
  listQuestionCategories: vi.fn<QuestionEditorWriter['listQuestionCategories']>(),
  getQuestionAnswerCounts: vi.fn<QuestionEditorWriter['getQuestionAnswerCounts']>(),
  nextSortOrder: vi.fn<QuestionEditorWriter['nextSortOrder']>(),
  createQuestion: vi.fn<QuestionEditorWriter['createQuestion']>(),
  saveQuestion: vi.fn<QuestionEditorWriter['saveQuestion']>()
} satisfies QuestionEditorWriter;

beforeEach(() => {
  for (const mock of Object.values(writer)) mock.mockReset();
  writer.getQuestion.mockResolvedValue({ type: 'success', question: storedRow(), category: CATEGORIES[0] });
  writer.listQuestionCategories.mockResolvedValue({ type: 'success', categories: CATEGORIES });
  writer.getQuestionAnswerCounts.mockResolvedValue(countsOf(2, 1));
  writer.nextSortOrder.mockResolvedValue({ type: 'success', sortOrder: 5 });
  writer.createQuestion.mockResolvedValue({ type: 'created', id: NEW_QUESTION_ID });
  writer.saveQuestion.mockResolvedValue({ type: 'saved', version: NEW_VERSION });
});

function save(form: FormData) {
  return saveQuestionEdit({ writer, id: QUESTION_ID, form, locales: LOCALES, defaultLocale: 'en', scope: SCOPE });
}

function create(form: FormData) {
  return createQuestionFromForm({ writer, form, locales: LOCALES, defaultLocale: 'en', scope: SCOPE });
}

/** Every property name anywhere in a value. */
function keysDeep(value: unknown): Array<string> {
  if (Array.isArray(value)) return value.flatMap(keysDeep);
  if (value instanceof Map) return [...value.values()].flatMap(keysDeep);
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, item]) => [key, ...keysDeep(item)]);
}

describe('loadQuestionEditor', () => {
  it('edit: reads the question, the categories and the counts at once', async () => {
    const load = await loadQuestionEditor({ writer, questionId: QUESTION_ID, categoryParam: null });
    expect(load).toEqual({
      type: 'ok',
      question: storedRow(),
      categories: CATEGORIES,
      counts: { candidates: 2, organizations: 1 },
      initialCategoryId: null
    });
    expect(writer.getQuestion).toHaveBeenCalledWith(QUESTION_ID);
    expect(writer.listQuestionCategories).toHaveBeenCalledOnce();
    expect(writer.getQuestionAnswerCounts).toHaveBeenCalledOnce();
  });

  it('edit: a question with no count entry has 0 answers', async () => {
    writer.getQuestionAnswerCounts.mockResolvedValue({ type: 'success', counts: new Map() });
    const load = await loadQuestionEditor({ writer, questionId: QUESTION_ID, categoryParam: null });
    expect(load).toMatchObject({ type: 'ok', counts: { candidates: 0, organizations: 0 } });
  });

  it('edit: a question the admin cannot see is not-found', async () => {
    writer.getQuestion.mockResolvedValue({ type: 'not-found' });
    expect(await loadQuestionEditor({ writer, questionId: QUESTION_ID, categoryParam: null })).toEqual({
      type: 'not-found'
    });
  });

  it('edit: a failed question or category read is a failure', async () => {
    writer.getQuestion.mockResolvedValue({ type: 'failure' });
    expect(await loadQuestionEditor({ writer, questionId: QUESTION_ID, categoryParam: null })).toEqual({
      type: 'failure'
    });
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedRow(), category: CATEGORIES[0] });
    writer.listQuestionCategories.mockResolvedValue({ type: 'failure' });
    expect(await loadQuestionEditor({ writer, questionId: QUESTION_ID, categoryParam: null })).toEqual({
      type: 'failure'
    });
  });

  it('edit: a failed count read leaves the counts unknown', async () => {
    writer.getQuestionAnswerCounts.mockResolvedValue({ type: 'failure' });
    const load = await loadQuestionEditor({ writer, questionId: QUESTION_ID, categoryParam: null });
    expect(load).toMatchObject({ type: 'ok', question: storedRow(), counts: null });
  });

  it('create: a category of the project is preselected; anything else is not', async () => {
    expect(await loadQuestionEditor({ writer, questionId: null, categoryParam: OTHER_CATEGORY_ID })).toEqual({
      type: 'ok',
      question: null,
      categories: CATEGORIES,
      counts: null,
      initialCategoryId: OTHER_CATEGORY_ID
    });
    expect(writer.getQuestion).not.toHaveBeenCalled();
    expect(writer.getQuestionAnswerCounts).not.toHaveBeenCalled();
    for (const param of [FOREIGN_CATEGORY_ID, 'junk', null])
      expect(await loadQuestionEditor({ writer, questionId: null, categoryParam: param })).toMatchObject({
        initialCategoryId: null
      });
  });

  it('create: a failed category read is a failure', async () => {
    writer.listQuestionCategories.mockResolvedValue({ type: 'failure' });
    expect(await loadQuestionEditor({ writer, questionId: null, categoryParam: null })).toEqual({ type: 'failure' });
  });
});

describe('saveQuestionEdit', () => {
  it('no expectedVersion → 400 malformed, nothing read or written', async () => {
    const form = numberForm();
    form.delete('expectedVersion');
    expect(await save(form)).toEqual({ status: 400, body: { type: 'malformed' } });
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('a structurally malformed post → 400 malformed', async () => {
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedOrdinal(), category: CATEGORIES[0] });
    expect(await save(ordinalForm(undefined, { 'choices.order': '[{' }))).toEqual({
      status: 400,
      body: { type: 'malformed' }
    });
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('field errors → 422 with the errors and the posted model', async () => {
    const reply = await save(numberForm({ 'name.en': '' }));
    expect(reply.status).toBe(422);
    if (reply.body.type !== 'invalid') throw new Error('not invalid');
    expect(reply.body.errors).toContainEqual({ field: 'name', code: 'nameMissing', params: { language: 'en' } });
    expect(reply.body.values.name).toEqual({ en: '', fi: 'Verot' });
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('a category id outside the project → 422 categoryMissing', async () => {
    const reply = await save(numberForm({ category_id: FOREIGN_CATEGORY_ID }));
    expect(reply.status).toBe(422);
    if (reply.body.type !== 'invalid') throw new Error('not invalid');
    expect(reply.body.errors).toContainEqual({ field: 'category_id', code: 'categoryMissing' });
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('a question deleted since the page loaded → 404 refused not-found', async () => {
    writer.getQuestion.mockResolvedValue({ type: 'not-found' });
    expect(await save(numberForm())).toEqual({ status: 404, body: { type: 'refused', reason: 'not-found' } });
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('a version that differs from the posted one → 409 changed with the current row and fresh counts, no write', async () => {
    const current = storedRow({ updated_at: NEW_VERSION, name: { en: 'Tax policy', fi: 'Veropolitiikka' } });
    writer.getQuestion.mockResolvedValue({ type: 'success', question: current, category: CATEGORIES[0] });
    writer.getQuestionAnswerCounts.mockResolvedValue(countsOf(7, 2));
    expect(await save(numberForm({ 'name.en': 'Tax' }))).toEqual({
      status: 409,
      body: { type: 'changed', current, counts: { candidates: 7, organizations: 2 } }
    });
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('no change at all → 200 saved with the stored version, no write', async () => {
    expect(await save(numberForm())).toEqual({
      status: 200,
      body: { type: 'saved', version: VERSION, movedTo: null }
    });
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('a semantic change to an answered question without the flag → 409 confirm with the changes and counts, no write', async () => {
    writer.getQuestionAnswerCounts.mockResolvedValue(countsOf(2, 1));
    expect(await save(numberForm({ 'settings.max': '10' }))).toEqual({
      status: 409,
      body: {
        type: 'confirm',
        changes: [{ code: 'bounds', type: 'number', keys: ['max'] }],
        counts: { candidates: 2, organizations: 1 }
      }
    });
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('a semantic change with unknown counts without the flag → 409 confirm with counts null', async () => {
    writer.getQuestionAnswerCounts.mockResolvedValue({ type: 'failure' });
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedOrdinal(), category: CATEGORIES[0] });
    const reply = await save(ordinalForm(['1', '2', '4']));
    expect(reply.status).toBe(409);
    expect(reply.body).toMatchObject({ type: 'confirm', counts: null });
    if (reply.body.type !== 'confirm') throw new Error('not confirm');
    expect(reply.body.changes).toEqual([{ code: 'choiceValue', position: 3, id: 'choice-000002', from: 3, to: 4 }]);
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('filling in a missing choice label translation of an answered question → written without confirmation', async () => {
    writer.getQuestion.mockResolvedValue({
      type: 'success',
      question: storedOrdinalMissingFi(),
      category: CATEGORIES[0]
    });
    const reply = await save(ordinalForm(['1', '2', '3'], { 'choices.c1.label.fi': 'Ehkä' }));
    expect(reply).toEqual({ status: 200, body: { type: 'saved', version: NEW_VERSION, movedTo: null } });
    expect(writer.saveQuestion).toHaveBeenCalledOnce();
  });

  it('changing a non-empty choice label of an answered draft question without the flag → 409 confirm with one choiceLabel', async () => {
    writer.getQuestion.mockResolvedValue({
      type: 'success',
      question: { ...storedOrdinalMissingFi(), draft: true },
      category: CATEGORIES[0]
    });
    const reply = await save(
      ordinalForm(['1', '2', '3'], { 'choices.c1.label.en': 'Perhaps', 'choices.c1.label.fi': '' })
    );
    expect(reply.status).toBe(409);
    if (reply.body.type !== 'confirm') throw new Error('not confirm');
    expect(reply.body.changes).toEqual([
      { code: 'choiceLabel', position: 2, id: 'choice-000001', label: { en: 'Perhaps', fi: '' } }
    ]);
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('a semantic change with confirmed=true → written', async () => {
    const reply = await save(numberForm({ 'settings.max': '10', confirmed: 'true' }));
    expect(reply).toEqual({ status: 200, body: { type: 'saved', version: NEW_VERSION, movedTo: null } });
    expect(writer.saveQuestion).toHaveBeenCalledWith(
      QUESTION_ID,
      { custom_data: { infoSections: INFO_SECTIONS, min: 0, max: 10 } },
      VERSION
    );
  });

  it('confirmed with any other value than "true" still asks', async () => {
    const reply = await save(numberForm({ 'settings.max': '10', confirmed: 'on' }));
    expect(reply.body.type).toBe('confirm');
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('a semantic change to a question with no answers → written without confirmation', async () => {
    writer.getQuestionAnswerCounts.mockResolvedValue(countsOf(0, 0));
    const reply = await save(numberForm({ 'settings.max': '10' }));
    expect(reply.body.type).toBe('saved');
    expect(writer.saveQuestion).toHaveBeenCalledOnce();
  });

  it('a change that leaves a published question lacking a translation → 422 notReady with the reasons, no write', async () => {
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedText(), category: CATEGORIES[0] });
    const reply = await save(textForm({ 'name.fi': '' }));
    expect(reply).toEqual({
      status: 422,
      body: { type: 'notReady', reasons: [{ code: 'nameMissing', locales: ['fi'] }] }
    });
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('the same change to a draft question → written', async () => {
    writer.getQuestion.mockResolvedValue({
      type: 'success',
      question: { ...storedText(), draft: true },
      category: CATEGORIES[0]
    });
    const reply = await save(textForm({ 'name.fi': '' }));
    expect(reply.body.type).toBe('saved');
    expect(writer.saveQuestion).toHaveBeenCalledWith(QUESTION_ID, { name: { en: 'Taxes' } }, VERSION);
  });

  it('no scope choices → 500 refused failure, nothing read or written', async () => {
    const reply = await saveQuestionEdit({
      writer,
      id: QUESTION_ID,
      form: textForm({ 'name.en': 'Tax policy' }),
      locales: LOCALES,
      defaultLocale: 'en',
      scope: null
    });
    expect(reply).toEqual({ status: 500, body: { type: 'refused', reason: 'failure' } });
    expect(writer.getQuestion).not.toHaveBeenCalled();
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('a text-only change → only the changed columns, with the posted version', async () => {
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedText(), category: CATEGORIES[0] });
    const reply = await save(textForm({ 'name.en': 'Tax policy' }));
    expect(reply).toEqual({ status: 200, body: { type: 'saved', version: NEW_VERSION, movedTo: null } });
    expect(writer.saveQuestion).toHaveBeenCalledWith(QUESTION_ID, { name: { en: 'Tax policy', fi: 'Verot' } }, VERSION);
  });

  it('custom_data: clearing max keeps every key the form does not own', async () => {
    const reply = await save(numberForm({ 'settings.max': '', confirmed: 'true' }));
    expect(reply.body.type).toBe('saved');
    expect(writer.saveQuestion).toHaveBeenCalledWith(
      QUESTION_ID,
      { custom_data: { infoSections: INFO_SECTIONS, min: 0 } },
      VERSION
    );
  });

  it('a move to another category → placed last there in the same write, movedTo named', async () => {
    const reply = await save(numberForm({ category_id: OTHER_CATEGORY_ID }));
    expect(reply).toEqual({
      status: 200,
      body: { type: 'saved', version: NEW_VERSION, movedTo: OTHER_CATEGORY_ID }
    });
    expect(writer.nextSortOrder).toHaveBeenCalledWith(OTHER_CATEGORY_ID);
    expect(writer.saveQuestion).toHaveBeenCalledWith(
      QUESTION_ID,
      { category_id: OTHER_CATEGORY_ID, sort_order: 5 },
      VERSION
    );
  });

  it('a move to a category of another type is semantic and asks first', async () => {
    const reply = await save(numberForm({ category_id: INFO_CATEGORY_ID }));
    expect(reply.body).toEqual({
      type: 'confirm',
      changes: [{ code: 'categoryType', from: 'opinion', to: 'info' }],
      counts: { candidates: 2, organizations: 1 }
    });
    expect(writer.nextSortOrder).not.toHaveBeenCalled();
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('a failed key read for a move → 500 refused failure, no write', async () => {
    writer.nextSortOrder.mockResolvedValue({ type: 'failure' });
    expect(await save(numberForm({ category_id: OTHER_CATEGORY_ID }))).toEqual({
      status: 500,
      body: { type: 'refused', reason: 'failure' }
    });
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('a write refused as changed → re-read, 409 changed with the current row and counts', async () => {
    const current = storedText();
    current.updated_at = NEW_VERSION;
    writer.getQuestion
      .mockResolvedValueOnce({ type: 'success', question: storedText(), category: CATEGORIES[0] })
      .mockResolvedValueOnce({ type: 'success', question: current, category: CATEGORIES[0] });
    writer.getQuestionAnswerCounts.mockResolvedValueOnce(countsOf(2, 1)).mockResolvedValueOnce(countsOf(4, 0));
    writer.saveQuestion.mockResolvedValue({ type: 'changed' });
    expect(await save(textForm({ 'name.en': 'Tax policy' }))).toEqual({
      status: 409,
      body: { type: 'changed', current, counts: { candidates: 4, organizations: 0 } }
    });
    expect(writer.getQuestion).toHaveBeenCalledTimes(2);
  });

  it('a write refused as changed whose re-read finds no row → 404 refused not-found', async () => {
    writer.getQuestion
      .mockResolvedValueOnce({ type: 'success', question: storedText(), category: CATEGORIES[0] })
      .mockResolvedValueOnce({ type: 'not-found' });
    writer.saveQuestion.mockResolvedValue({ type: 'changed' });
    expect(await save(textForm({ 'name.en': 'Tax policy' }))).toEqual({
      status: 404,
      body: { type: 'refused', reason: 'not-found' }
    });
  });

  it.each([
    ['answersInvalidated', 409],
    ['invalid', 400],
    ['forbidden', 403],
    ['not-found', 404],
    ['failure', 500]
  ] as const)('a write refused as %s → %i refused with that reason', async (reason, status) => {
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedText(), category: CATEGORIES[0] });
    writer.saveQuestion.mockResolvedValue({ type: reason });
    expect(await save(textForm({ 'name.en': 'Tax policy' }))).toEqual({
      status,
      body: { type: 'refused', reason }
    });
  });

  it('a failed re-read or category read → 500 refused failure', async () => {
    writer.getQuestion.mockResolvedValue({ type: 'failure' });
    expect(await save(numberForm())).toEqual({ status: 500, body: { type: 'refused', reason: 'failure' } });
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedRow(), category: CATEGORIES[0] });
    writer.listQuestionCategories.mockResolvedValue({ type: 'failure' });
    expect(await save(numberForm())).toEqual({ status: 500, body: { type: 'refused', reason: 'failure' } });
    expect(writer.saveQuestion).not.toHaveBeenCalled();
  });

  it('no reply body carries a property named message', async () => {
    const replies = [];
    for (const outcome of ['changed', 'answersInvalidated', 'invalid', 'forbidden', 'not-found', 'failure'] as const) {
      writer.saveQuestion.mockResolvedValue({ type: outcome });
      replies.push(await save(numberForm({ 'name.en': 'Tax policy' })));
    }
    replies.push(await save(numberForm({ 'name.en': '' })));
    replies.push(await save(numberForm({ 'settings.max': '10' })));
    for (const reply of replies) expect(keysDeep(reply.body)).not.toContain('message');
  });
});

describe('createQuestionFromForm', () => {
  it('a valid post → the form columns only, 303 created with the id', async () => {
    const reply = await create(multipleChoiceForm({ category_id: OTHER_CATEGORY_ID }));
    expect(reply).toEqual({ status: 303, body: { type: 'created', id: NEW_QUESTION_ID } });
    const [fields] = writer.createQuestion.mock.calls[0];
    expect(fields).toMatchObject({
      type: 'multipleChoiceCategorical',
      category_id: OTHER_CATEGORY_ID,
      name: { en: 'Taxes', fi: 'Verot' },
      custom_data: { maxSelections: 2 },
      choices: [
        { id: 'choice-aaaaaa', label: { en: 'Bus', fi: 'Bussi' } },
        { id: 'choice-bbbbbb', label: { en: 'Train', fi: 'Juna' } }
      ]
    });
    expect(Object.keys(fields)).not.toContain('sort_order');
    expect(Object.keys(fields)).not.toContain('draft');
    expect(Object.keys(fields)).not.toContain('external_id');
  });

  it('posted draft, external_id and sort_order are ignored', async () => {
    await create(multipleChoiceForm({ draft: 'false', external_id: 'mine', sort_order: '-1' }));
    const [fields] = writer.createQuestion.mock.calls[0];
    expect(keysDeep(fields)).not.toContain('draft');
    expect(keysDeep(fields)).not.toContain('external_id');
    expect(keysDeep(fields)).not.toContain('sort_order');
  });

  it('malformed → 400; field errors → 422; nothing created', async () => {
    expect(await create(multipleChoiceForm({ 'choices.order': 'nope' }))).toEqual({
      status: 400,
      body: { type: 'malformed' }
    });
    const reply = await create(multipleChoiceForm({ category_id: FOREIGN_CATEGORY_ID }));
    expect(reply.status).toBe(422);
    expect(writer.createQuestion).not.toHaveBeenCalled();
  });

  it('no scope choices → 500 refused failure, nothing created', async () => {
    const reply = await createQuestionFromForm({
      writer,
      form: multipleChoiceForm(),
      locales: LOCALES,
      defaultLocale: 'en',
      scope: null
    });
    expect(reply).toEqual({ status: 500, body: { type: 'refused', reason: 'failure' } });
    expect(writer.createQuestion).not.toHaveBeenCalled();
  });

  it('a failed category read → 500 refused failure', async () => {
    writer.listQuestionCategories.mockResolvedValue({ type: 'failure' });
    expect(await create(multipleChoiceForm())).toEqual({ status: 500, body: { type: 'refused', reason: 'failure' } });
  });

  it.each([
    ['forbidden', 403],
    ['invalid', 400],
    ['failure', 500]
  ] as const)('createQuestion %s → %i refused', async (reason, status) => {
    writer.createQuestion.mockResolvedValue({ type: reason });
    const reply = await create(multipleChoiceForm());
    expect(reply).toEqual({ status, body: { type: 'refused', reason } });
    expect(keysDeep(reply.body)).not.toContain('message');
  });
});
