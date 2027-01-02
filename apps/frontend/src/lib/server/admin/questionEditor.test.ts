/**
 * The question editor's server logic against a mocked writer: the load in both modes, a save that refuses a stale version with the current row and counts, asks for a confirmation when the database does, passes on what it finds lacking, keeps every `custom_data` key it does not own, places a moved question last in its new category and answers every writer outcome as a code; and a create that passes only the editor's columns.
 *
 * @vitest-environment node
 */
import { isActionFailure } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createQuestion, loadQuestionEditor, saveQuestionEdit } from './questionEditor';
import type { AdminQuestionCategoryRow, AdminQuestionEditorRow, AdminQuestionRow } from '@openvaa/app-shared';
import type { ActionFailure } from '@sveltejs/kit';
import type { QuestionFormModel } from '#lib/admin/questions/questionForm.ts';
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

/** The contents the editor of the stored question holds. */
function modelOf(type: QuestionFormModel['type'], overrides: Partial<QuestionFormModel> = {}): QuestionFormModel {
  return {
    name: { en: 'Taxes', fi: 'Verot' },
    short_name: { en: '', fi: '' },
    info: { en: '', fi: '' },
    type,
    category_id: CATEGORY_ID,
    choices: [],
    settings: {},
    allowOpen: true,
    required: true,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    ...overrides
  };
}

/** The number question, its stored bounds unchanged unless overridden. */
function numberModel(overrides: Partial<QuestionFormModel> = {}): QuestionFormModel {
  return modelOf('number', { settings: { min: '0', max: '5' }, ...overrides });
}

function textModel(overrides: Partial<QuestionFormModel> = {}): QuestionFormModel {
  return modelOf('text', { settings: { maxlength: '' }, ...overrides });
}

/** The ordinal question with the given values of its three choices and label of the middle one. */
function ordinalModel(values = ['1', '2', '3'], middleLabel = { en: 'Maybe', fi: 'Ehkä' }): QuestionFormModel {
  const labels = [{ en: 'No', fi: 'Ei' }, middleLabel, { en: 'Yes', fi: 'Kyllä' }];
  return modelOf('singleChoiceOrdinal', {
    choices: labels.map((label, i) => ({ key: `c${i}`, id: `choice-00000${i}`, label, value: values[i] }))
  });
}

/** A new multiple-choice question. */
function multipleChoiceModel(overrides: Partial<QuestionFormModel> = {}): QuestionFormModel {
  return modelOf('multipleChoiceCategorical', {
    choices: [
      { key: 'c0', id: 'choice-aaaaaa', label: { en: 'Bus', fi: 'Bussi' }, value: '' },
      { key: 'c1', id: 'choice-bbbbbb', label: { en: 'Train', fi: 'Juna' }, value: '' }
    ],
    settings: { minSelections: '', maxSelections: '2' },
    ...overrides
  });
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
  listQuestionsAndCategories: vi.fn<QuestionEditorWriter['listQuestionsAndCategories']>(),
  saveQuestions: vi.fn<QuestionEditorWriter['saveQuestions']>()
} satisfies QuestionEditorWriter;

beforeEach(() => {
  for (const mock of Object.values(writer)) mock.mockReset();
  writer.getQuestion.mockResolvedValue({ type: 'success', question: storedRow(), category: CATEGORIES[0] });
  writer.listQuestionCategories.mockResolvedValue({ type: 'success', categories: CATEGORIES });
  writer.listQuestionsAndCategories.mockResolvedValue({ type: 'success', categories: CATEGORIES, questions: [] });
  writer.getQuestionAnswerCounts.mockResolvedValue(countsOf(2, 1));
  writer.nextSortOrder.mockResolvedValue({ type: 'success', sortOrder: 5 });
  writer.createQuestion.mockResolvedValue({ type: 'created', id: NEW_QUESTION_ID });
  writer.saveQuestions.mockResolvedValue({ type: 'saved', versions: { [QUESTION_ID]: NEW_VERSION } });
});

/** A reply's data, whether it is a success or a failure. */
type ReplyBody<TReply> = TReply extends ActionFailure<infer TData> ? TData : TReply;

/** A reply with the status it is sent with. */
function answered<TReply extends object>(reply: TReply): { status: number; body: ReplyBody<TReply> } {
  const { status, data } = isActionFailure(reply) ? reply : { status: 200, data: reply };
  return { status, body: data as ReplyBody<TReply> };
}

async function save(
  question: QuestionFormModel,
  confirmed = false,
  shareChoicesWith: Array<{ id: string; expectedVersion: string }> = []
) {
  const reply = await saveQuestionEdit({
    writer,
    id: QUESTION_ID,
    question,
    expectedVersion: VERSION,
    confirmed,
    shareChoicesWith,
    locales: LOCALES,
    scope: SCOPE
  });
  return answered(reply);
}

async function create(question: QuestionFormModel) {
  return answered(await createQuestion({ writer, question, locales: LOCALES, scope: SCOPE }));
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
      initialCategoryId: null,
      scaleQuestions: []
    });
    expect(writer.getQuestion).toHaveBeenCalledWith(QUESTION_ID);
    expect(writer.listQuestionsAndCategories).toHaveBeenCalledOnce();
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
    writer.listQuestionsAndCategories.mockResolvedValue({ type: 'failure' });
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
      initialCategoryId: OTHER_CATEGORY_ID,
      scaleQuestions: []
    });
    expect(writer.getQuestion).not.toHaveBeenCalled();
    expect(writer.getQuestionAnswerCounts).not.toHaveBeenCalled();
    for (const param of [FOREIGN_CATEGORY_ID, 'junk', null])
      expect(await loadQuestionEditor({ writer, questionId: null, categoryParam: param })).toMatchObject({
        initialCategoryId: null
      });
  });

  it('create: a failed category read is a failure', async () => {
    writer.listQuestionsAndCategories.mockResolvedValue({ type: 'failure' });
    expect(await loadQuestionEditor({ writer, questionId: null, categoryParam: null })).toEqual({ type: 'failure' });
  });
});

describe('saveQuestionEdit', () => {
  it('field errors → 422 with the errors and the given contents', async () => {
    const reply = await save(numberModel({ name: { en: '', fi: 'Verot' } }));
    expect(reply.status).toBe(422);
    if (reply.body.type !== 'invalid') throw new Error('not invalid');
    expect(reply.body.errors).toContainEqual({ field: 'name', code: 'nameMissing', params: { language: 'en' } });
    expect(reply.body.values.name).toEqual({ en: '', fi: 'Verot' });
    expect(writer.saveQuestions).not.toHaveBeenCalled();
  });

  it('a category id outside the project → 422 categoryMissing', async () => {
    const reply = await save(numberModel({ category_id: FOREIGN_CATEGORY_ID }));
    expect(reply.status).toBe(422);
    if (reply.body.type !== 'invalid') throw new Error('not invalid');
    expect(reply.body.errors).toContainEqual({ field: 'category_id', code: 'categoryMissing' });
    expect(writer.saveQuestions).not.toHaveBeenCalled();
  });

  it('a question deleted since the page loaded → 404 refused not-found', async () => {
    writer.getQuestion.mockResolvedValue({ type: 'not-found' });
    expect(await save(numberModel())).toEqual({ status: 404, body: { type: 'refused', reason: 'not-found' } });
    expect(writer.saveQuestions).not.toHaveBeenCalled();
  });

  it('a version that differs from the expected one → 409 changed with the current row and fresh counts, no write', async () => {
    const current = storedRow({ updated_at: NEW_VERSION, name: { en: 'Tax policy', fi: 'Veropolitiikka' } });
    writer.getQuestion.mockResolvedValue({ type: 'success', question: current, category: CATEGORIES[0] });
    writer.getQuestionAnswerCounts.mockResolvedValue(countsOf(7, 2));
    expect(await save(numberModel({ name: { en: 'Tax', fi: 'Verot' } }))).toEqual({
      status: 409,
      body: { type: 'changed', current, counts: { candidates: 7, organizations: 2 } }
    });
    expect(writer.getQuestionAnswerCounts).toHaveBeenCalledOnce();
    expect(writer.saveQuestions).not.toHaveBeenCalled();
  });

  it('no change at all → 200 saved with the stored version, no write', async () => {
    expect(await save(numberModel())).toEqual({
      status: 200,
      body: { type: 'saved', version: VERSION, movedTo: null, sharedCount: 0 }
    });
    expect(writer.saveQuestions).not.toHaveBeenCalled();
  });

  it('a semantic change to an answered question unconfirmed, refused by the database → 409 confirm with the changes and counts', async () => {
    writer.saveQuestions.mockResolvedValue({ type: 'unconfirmed' });
    writer.getQuestionAnswerCounts.mockResolvedValue(countsOf(2, 1));
    expect(await save(numberModel({ settings: { min: '0', max: '10' } }))).toEqual({
      status: 409,
      body: {
        type: 'confirm',
        changes: [{ code: 'bounds', type: 'number', keys: ['max'] }],
        wording: [],
        counts: { candidates: 2, organizations: 1 },
        questions: 1
      }
    });
    expect(writer.saveQuestions).toHaveBeenCalledWith(
      [{ id: QUESTION_ID, changes: expect.anything(), expectedVersion: VERSION }],
      { confirmed: false }
    );
    expect(writer.getQuestionAnswerCounts).toHaveBeenCalledOnce();
  });

  it('a semantic change with unknown counts unconfirmed → 409 confirm with counts null', async () => {
    writer.saveQuestions.mockResolvedValue({ type: 'unconfirmed' });
    writer.getQuestionAnswerCounts.mockResolvedValue({ type: 'failure' });
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedOrdinal(), category: CATEGORIES[0] });
    const reply = await save(ordinalModel(['1', '2', '4']));
    expect(reply.status).toBe(409);
    expect(reply.body).toMatchObject({ type: 'confirm', counts: null });
    if (reply.body.type !== 'confirm') throw new Error('not confirm');
    expect(reply.body.changes).toEqual([{ code: 'choiceValue', position: 3, id: 'choice-000002', from: 3, to: 4 }]);
  });

  it('filling in a missing choice label translation of an answered question → written without confirmation', async () => {
    writer.getQuestion.mockResolvedValue({
      type: 'success',
      question: storedOrdinalMissingFi(),
      category: CATEGORIES[0]
    });
    const reply = await save(ordinalModel());
    expect(reply).toEqual({
      status: 200,
      body: { type: 'saved', version: NEW_VERSION, movedTo: null, sharedCount: 0 }
    });
    expect(writer.saveQuestions).toHaveBeenCalledOnce();
  });

  it('changing a non-empty choice label of an answered draft question unconfirmed → 409 confirm with one choiceLabel', async () => {
    writer.saveQuestions.mockResolvedValue({ type: 'unconfirmed' });
    writer.getQuestion.mockResolvedValue({
      type: 'success',
      question: { ...storedOrdinalMissingFi(), draft: true },
      category: CATEGORIES[0]
    });
    const reply = await save(ordinalModel(undefined, { en: 'Perhaps', fi: '' }));
    expect(reply.status).toBe(409);
    if (reply.body.type !== 'confirm') throw new Error('not confirm');
    expect(reply.body.changes).toEqual([
      { code: 'choiceLabel', position: 2, id: 'choice-000001', label: { en: 'Perhaps', fi: '' } }
    ]);
  });

  it('a semantic change that is confirmed → written', async () => {
    const reply = await save(numberModel({ settings: { min: '0', max: '10' } }), true);
    expect(reply).toEqual({
      status: 200,
      body: { type: 'saved', version: NEW_VERSION, movedTo: null, sharedCount: 0 }
    });
    expect(writer.saveQuestions).toHaveBeenCalledWith(
      [
        {
          id: QUESTION_ID,
          changes: { custom_data: { infoSections: INFO_SECTIONS, min: 0, max: 10 } },
          expectedVersion: VERSION
        }
      ],
      { confirmed: true }
    );
    expect(writer.getQuestionAnswerCounts).not.toHaveBeenCalled();
  });

  it('a change that leaves a published question lacking a translation, refused by the database → 422 notReady with its reasons', async () => {
    writer.saveQuestions.mockResolvedValue({ type: 'notReady', reasons: [{ code: 'nameMissing', locales: ['fi'] }] });
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedText(), category: CATEGORIES[0] });
    const reply = await save(textModel({ name: { en: 'Taxes', fi: '' } }), true);
    expect(reply).toEqual({
      status: 422,
      body: { type: 'notReady', reasons: [{ code: 'nameMissing', locales: ['fi'] }] }
    });
  });

  it('no scope choices → 500 refused failure, nothing read or written', async () => {
    const reply = await saveQuestionEdit({
      writer,
      id: QUESTION_ID,
      question: textModel({ name: { en: 'Tax policy', fi: 'Verot' } }),
      expectedVersion: VERSION,
      confirmed: false,
      shareChoicesWith: [],
      locales: LOCALES,
      scope: null
    });
    expect(answered(reply)).toEqual({ status: 500, body: { type: 'refused', reason: 'failure' } });
    expect(writer.getQuestion).not.toHaveBeenCalled();
    expect(writer.saveQuestions).not.toHaveBeenCalled();
  });

  it.each([
    ['answered', countsOf(2, 1), { candidates: 2, organizations: 1 }],
    ['uncounted', { type: 'failure' as const }, null]
  ])('a new wording of an %s question unconfirmed, refused by the database → 409 confirm', async (_, read, counts) => {
    writer.saveQuestions.mockResolvedValue({ type: 'unconfirmed' });
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedText(), category: CATEGORIES[0] });
    writer.getQuestionAnswerCounts.mockResolvedValue(read);
    expect(await save(textModel({ name: { en: 'Tax policy', fi: 'Verot' } }))).toEqual({
      status: 409,
      body: { type: 'confirm', changes: [], wording: ['name'], counts, questions: 1 }
    });
  });

  it('a text-only change of an unanswered question → only the changed columns, with the expected version', async () => {
    writer.getQuestionAnswerCounts.mockResolvedValue(countsOf(0, 0));
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedText(), category: CATEGORIES[0] });
    const reply = await save(textModel({ name: { en: 'Tax policy', fi: 'Verot' } }));
    expect(reply).toEqual({
      status: 200,
      body: { type: 'saved', version: NEW_VERSION, movedTo: null, sharedCount: 0 }
    });
    expect(writer.saveQuestions).toHaveBeenCalledWith(
      [{ id: QUESTION_ID, changes: { name: { en: 'Tax policy', fi: 'Verot' } }, expectedVersion: VERSION }],
      { confirmed: false }
    );
  });

  it('custom_data: clearing max keeps every key the editor does not own', async () => {
    const reply = await save(numberModel({ settings: { min: '0', max: '' } }), true);
    expect(reply.body.type).toBe('saved');
    expect(writer.saveQuestions).toHaveBeenCalledWith(
      [
        { id: QUESTION_ID, changes: { custom_data: { infoSections: INFO_SECTIONS, min: 0 } }, expectedVersion: VERSION }
      ],
      { confirmed: true }
    );
  });

  it('a move to another category → placed last there in the same write, movedTo named', async () => {
    const reply = await save(numberModel({ category_id: OTHER_CATEGORY_ID }));
    expect(reply).toEqual({
      status: 200,
      body: { type: 'saved', version: NEW_VERSION, movedTo: OTHER_CATEGORY_ID, sharedCount: 0 }
    });
    expect(writer.nextSortOrder).toHaveBeenCalledWith(OTHER_CATEGORY_ID);
    expect(writer.saveQuestions).toHaveBeenCalledWith(
      [{ id: QUESTION_ID, changes: { category_id: OTHER_CATEGORY_ID, sort_order: 5 }, expectedVersion: VERSION }],
      { confirmed: false }
    );
  });

  it('a move to a category of another type of an answered question asks first', async () => {
    writer.saveQuestions.mockResolvedValue({ type: 'unconfirmed' });
    const reply = await save(numberModel({ category_id: INFO_CATEGORY_ID }));
    expect(reply.body).toEqual({
      type: 'confirm',
      changes: [{ code: 'categoryType', from: 'opinion', to: 'info' }],
      wording: [],
      counts: { candidates: 2, organizations: 1 },
      questions: 1
    });
  });

  it('a failed key read for a move → 500 refused failure, no write', async () => {
    writer.nextSortOrder.mockResolvedValue({ type: 'failure' });
    expect(await save(numberModel({ category_id: OTHER_CATEGORY_ID }))).toEqual({
      status: 500,
      body: { type: 'refused', reason: 'failure' }
    });
    expect(writer.saveQuestions).not.toHaveBeenCalled();
  });

  it('a write refused as changed → re-read, 409 changed with the current row and counts', async () => {
    const current = storedText();
    current.updated_at = NEW_VERSION;
    writer.getQuestion
      .mockResolvedValueOnce({ type: 'success', question: storedText(), category: CATEGORIES[0] })
      .mockResolvedValueOnce({ type: 'success', question: current, category: CATEGORIES[0] });
    writer.getQuestionAnswerCounts.mockResolvedValue(countsOf(4, 0));
    writer.saveQuestions.mockResolvedValue({ type: 'changed' });
    expect(await save(textModel({ name: { en: 'Tax policy', fi: 'Verot' } }), true)).toEqual({
      status: 409,
      body: { type: 'changed', current, counts: { candidates: 4, organizations: 0 } }
    });
    expect(writer.getQuestion).toHaveBeenCalledTimes(2);
    expect(writer.getQuestionAnswerCounts).toHaveBeenCalledOnce();
  });

  it('a write refused as changed whose re-read finds no row → 404 refused not-found', async () => {
    writer.getQuestion
      .mockResolvedValueOnce({ type: 'success', question: storedText(), category: CATEGORIES[0] })
      .mockResolvedValueOnce({ type: 'not-found' });
    writer.saveQuestions.mockResolvedValue({ type: 'changed' });
    expect(await save(textModel({ name: { en: 'Tax policy', fi: 'Verot' } }), true)).toEqual({
      status: 404,
      body: { type: 'refused', reason: 'not-found' }
    });
  });

  it.each([
    ['answersInvalidated', 409],
    ['invalid', 400],
    ['forbidden', 403],
    ['failure', 500]
  ] as const)('a write refused as %s → %i refused with that reason', async (reason, status) => {
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedText(), category: CATEGORIES[0] });
    writer.saveQuestions.mockResolvedValue({ type: reason });
    expect(await save(textModel({ name: { en: 'Tax policy', fi: 'Verot' } }), true)).toEqual({
      status,
      body: { type: 'refused', reason }
    });
  });

  it('a failed re-read or category read → 500 refused failure', async () => {
    writer.getQuestion.mockResolvedValue({ type: 'failure' });
    expect(await save(numberModel())).toEqual({ status: 500, body: { type: 'refused', reason: 'failure' } });
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedRow(), category: CATEGORIES[0] });
    writer.listQuestionCategories.mockResolvedValue({ type: 'failure' });
    expect(await save(numberModel())).toEqual({ status: 500, body: { type: 'refused', reason: 'failure' } });
    expect(writer.saveQuestions).not.toHaveBeenCalled();
  });

  it('no reply body carries a property named message', async () => {
    const replies = [];
    for (const outcome of ['changed', 'answersInvalidated', 'invalid', 'forbidden', 'failure'] as const) {
      writer.saveQuestions.mockResolvedValue({ type: outcome });
      replies.push(await save(numberModel({ name: { en: 'Tax policy', fi: 'Verot' } }), true));
    }
    replies.push(await save(numberModel({ name: { en: '', fi: 'Verot' } })));
    replies.push(await save(numberModel({ settings: { min: '0', max: '10' } })));
    for (const reply of replies) expect(keysDeep(reply.body)).not.toContain('message');
  });
});

describe('saveQuestionEdit, with the choices of other questions', () => {
  const OTHER_ID = '77777777-7777-4777-8777-777777777777';
  const OTHER_VERSION = '2026-01-01T00:00:00+00:00';
  const SHARED = [{ id: OTHER_ID, expectedVersion: OTHER_VERSION }];

  /** Another question with the same choices under ids of its own. */
  function otherOrdinal(overrides: Partial<AdminQuestionRow> = {}): AdminQuestionRow {
    const { custom_data: _, allow_open: __, required: ___, ...row } = storedOrdinal();
    return {
      ...row,
      id: OTHER_ID,
      updated_at: OTHER_VERSION,
      choices: row.choices!.map((choice, i) => ({ ...choice, id: `other-${i}` })),
      ...overrides
    };
  }

  function listed(...questions: Array<AdminQuestionRow>) {
    writer.listQuestionsAndCategories.mockResolvedValue({ type: 'success', categories: CATEGORIES, questions });
  }

  beforeEach(() => {
    writer.getQuestion.mockResolvedValue({ type: 'success', question: storedOrdinal(), category: CATEGORIES[0] });
    writer.saveQuestions.mockResolvedValue({
      type: 'saved',
      versions: { [QUESTION_ID]: NEW_VERSION, [OTHER_ID]: 'other' }
    });
    listed(otherOrdinal());
  });

  it('writes them together, the other question keeping its own choice ids', async () => {
    const reply = await save(ordinalModel(['1', '2', '3'], { en: 'Perhaps', fi: 'Ehkä' }), false, SHARED);
    expect(reply).toEqual({
      status: 200,
      body: { type: 'saved', version: NEW_VERSION, movedTo: null, sharedCount: 1 }
    });
    expect(writer.saveQuestions).toHaveBeenCalledOnce();
    const [edits, options] = writer.saveQuestions.mock.calls[0];
    expect(options).toEqual({ confirmed: false });
    expect(edits.map(({ id, expectedVersion }) => [id, expectedVersion])).toEqual([
      [QUESTION_ID, VERSION],
      [OTHER_ID, OTHER_VERSION]
    ]);
    expect(edits[1].changes).toEqual({
      choices: [
        { id: 'other-0', label: { en: 'No', fi: 'Ei' }, normalizableValue: 1 },
        { id: 'other-1', label: { en: 'Perhaps', fi: 'Ehkä' }, normalizableValue: 2 },
        { id: 'other-2', label: { en: 'Yes', fi: 'Kyllä' }, normalizableValue: 3 }
      ]
    });
  });

  it('writes this question alone when its choices did not change', async () => {
    const reply = await save({ ...ordinalModel(), name: { en: 'Tax policy', fi: 'Verot' } }, true, SHARED);
    expect(reply.body).toMatchObject({ type: 'saved', sharedCount: 0 });
    expect(writer.saveQuestions).toHaveBeenCalledOnce();
    expect(writer.saveQuestions.mock.calls[0][0].map(({ id }) => id)).toEqual([QUESTION_ID]);
  });

  it.each([
    ['gone', []],
    ['written since', [otherOrdinal({ updated_at: '2026-01-02T00:00:00+00:00' })]],
    ['with other choices', [otherOrdinal({ choices: otherOrdinal().choices!.slice(1) })]],
    ['of another type', [otherOrdinal({ type: 'singleChoiceCategorical' })]]
  ])('refuses all of it when the other question is %s', async (_, questions) => {
    listed(...questions);
    const reply = await save(ordinalModel(['1', '2', '4']), true, SHARED);
    expect(reply).toEqual({ status: 409, body: { type: 'refused', reason: 'sharedChanged' } });
    expect(writer.saveQuestions).not.toHaveBeenCalled();
  });

  it('counts the answers to all of them in the confirmation', async () => {
    writer.saveQuestions.mockResolvedValue({ type: 'unconfirmed' });
    writer.getQuestionAnswerCounts.mockResolvedValue({
      type: 'success',
      counts: new Map([
        [QUESTION_ID, { candidates: 2, organizations: 1 }],
        [OTHER_ID, { candidates: 5, organizations: 0 }]
      ])
    });
    const reply = await save(ordinalModel(['1', '2', '4']), false, SHARED);
    expect(reply.status).toBe(409);
    expect(reply.body).toMatchObject({
      type: 'confirm',
      counts: { candidates: 7, organizations: 1 },
      questions: 2
    });
  });

  it('answers a write over another version as this question changed, or another one', async () => {
    writer.saveQuestions.mockResolvedValue({ type: 'changed' });
    expect((await save(ordinalModel(['1', '2', '4']), true, SHARED)).body).toEqual({
      type: 'refused',
      reason: 'sharedChanged'
    });
    writer.getQuestion
      .mockResolvedValueOnce({ type: 'success', question: storedOrdinal(), category: CATEGORIES[0] })
      .mockResolvedValueOnce({
        type: 'success',
        question: { ...storedOrdinal(), updated_at: NEW_VERSION },
        category: CATEGORIES[0]
      });
    expect((await save(ordinalModel(['1', '2', '4']), true, SHARED)).body).toMatchObject({ type: 'changed' });
  });
});

describe('createQuestion', () => {
  it("valid contents → the editor's columns only, created with the id", async () => {
    const reply = await create(multipleChoiceModel({ category_id: OTHER_CATEGORY_ID }));
    expect(reply).toEqual({ status: 200, body: { type: 'created', id: NEW_QUESTION_ID } });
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

  it('field errors → 422; nothing created', async () => {
    const reply = await create(multipleChoiceModel({ category_id: FOREIGN_CATEGORY_ID }));
    expect(reply.status).toBe(422);
    expect(writer.createQuestion).not.toHaveBeenCalled();
  });

  it('no scope choices → 500 refused failure, nothing created', async () => {
    const reply = await createQuestion({
      writer,
      question: multipleChoiceModel(),
      locales: LOCALES,
      scope: null
    });
    expect(answered(reply)).toEqual({ status: 500, body: { type: 'refused', reason: 'failure' } });
    expect(writer.createQuestion).not.toHaveBeenCalled();
  });

  it('a failed category read → 500 refused failure', async () => {
    writer.listQuestionCategories.mockResolvedValue({ type: 'failure' });
    expect(await create(multipleChoiceModel())).toEqual({ status: 500, body: { type: 'refused', reason: 'failure' } });
  });

  it.each([
    ['forbidden', 403],
    ['invalid', 400],
    ['failure', 500]
  ] as const)('createQuestion %s → %i refused', async (reason, status) => {
    writer.createQuestion.mockResolvedValue({ type: reason });
    const reply = await create(multipleChoiceModel());
    expect(reply).toEqual({ status, body: { type: 'refused', reason } });
    expect(keysDeep(reply.body)).not.toContain('message');
  });
});
