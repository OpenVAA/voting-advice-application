/**
 * The Commands on questions and their categories: a publish reads the row first and is made once more after a `changed`, a save writes only what changed over the version given, and each outcome of the writer keeps its status and its reason. The checks of a question's own contents are those of `questionEditor`.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runTestCommand } from '#lib/testing/adminCommands.testUtils.ts';
import type * as I18n from '#lib/i18n/index.ts';
import type { AdminCommandName } from './index';

vi.mock('#lib/i18n/index.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof I18n>()),
  catalogMessageIn: (_key: string, { name }: { name: string }, locale: string) => `${name} (copy, ${locale})`
}));

const { projectLocales } = await import('#lib/admin/utils/localeNames.ts');
const { inProject } = await import('#lib/server/i18n/requestScope.testUtils.ts');

const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
const QUESTION_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_QUESTION_ID = '33333333-3333-4333-8333-333333333333';
const ELECTION_ID = '44444444-4444-4444-8444-444444444444';
const CONSTITUENCY_ID = '66666666-6666-4666-8666-666666666666';
const FOREIGN_ID = '99999999-9999-4999-8999-999999999999';
const VERSION = '2026-12-05T10:00:00.123456+00:00';
const NEW_VERSION = '2026-12-05T10:05:00.654321+00:00';
const SCOPE = {
  type: 'success',
  elections: [{ id: ELECTION_ID, external_id: 'municipal' }],
  constituencies: [{ id: CONSTITUENCY_ID, external_id: null }]
};
const POOL = projectLocales();

const writer = {
  getQuestion: vi.fn(),
  getQuestionCategory: vi.fn(),
  getQuestionAnswerCounts: vi.fn(),
  listQuestionCategories: vi.fn(),
  listScopeExternalIds: vi.fn(),
  createQuestion: vi.fn(),
  setQuestionDraft: vi.fn(),
  deleteQuestion: vi.fn(),
  deleteQuestions: vi.fn(),
  createQuestionCategory: vi.fn(),
  saveQuestionCategory: vi.fn(),
  setQuestionCategoryDraft: vi.fn(),
  deleteQuestionCategory: vi.fn(),
  reorderQuestions: vi.fn()
};

function run(name: AdminCommandName, payload: unknown) {
  return runTestCommand(name, payload, { writer });
}

function storedCategory(overrides: Record<string, unknown> = {}) {
  return {
    id: CATEGORY_ID,
    external_id: 'category-abcdefghij',
    name: { en: 'Economy', fi: 'Talous', sv: 'Ekonomi', da: 'Økonomi' },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: 2,
    draft: true,
    updated_at: VERSION,
    category_type: 'opinion',
    ...overrides
  };
}

function questionRead({ version = VERSION, categoryDraft = false } = {}) {
  return {
    type: 'success',
    question: { id: QUESTION_ID, updated_at: version, draft: true },
    category: storedCategory({ draft: categoryDraft })
  };
}

function categoryRead(category = storedCategory(), questions: Array<object> = []) {
  return { type: 'success', category, questions };
}

beforeEach(() => {
  for (const mock of Object.values(writer)) mock.mockReset();
  writer.listScopeExternalIds.mockResolvedValue(SCOPE);
  writer.getQuestion.mockResolvedValue(questionRead());
  writer.getQuestionCategory.mockResolvedValue(categoryRead());
  writer.getQuestionAnswerCounts.mockResolvedValue({
    type: 'success',
    counts: new Map([
      [QUESTION_ID, { candidates: 3, organizations: 1 }],
      [OTHER_QUESTION_ID, { candidates: 2, organizations: 0 }],
      [FOREIGN_ID, { candidates: 50, organizations: 5 }]
    ])
  });
});

describe('every Command on questions', () => {
  it.each<[string, AdminCommandName, unknown]>([
    ['a publish without an id', 'setQuestionDraft', { draft: false }],
    ['a publish of something that is no uuid', 'setQuestionDraft', { id: 'q1', draft: false }],
    ['a draft flag that is no boolean', 'setQuestionCategoryDraft', { id: CATEGORY_ID, draft: 'true' }],
    ['a delete of something that is no uuid', 'deleteQuestion', { id: 'q1' }],
    ['a delete of no questions', 'deleteQuestions', { ids: [] }],
    ['a delete of no category', 'deleteQuestionCategory', {}],
    ['an empty order', 'reorderQuestions', { order: [] }],
    [
      'an order of something that is no question',
      'reorderQuestions',
      { order: [{ category_id: CATEGORY_ID, question_ids: ['q1'] }] }
    ],
    ['a category saved over no version', 'saveQuestionCategory', { id: CATEGORY_ID, category: category() }],
    [
      'a category saved over a blank version',
      'saveQuestionCategory',
      { id: CATEGORY_ID, expectedVersion: ' ', category: category() }
    ],
    ['a question saved over no version', 'saveQuestion', { id: QUESTION_ID, question: question() }],
    [
      'a question saved with a confirmation that is no boolean',
      'saveQuestion',
      { id: QUESTION_ID, expectedVersion: VERSION, confirmed: 'yes', question: question() }
    ],
    [
      'two choices with one key',
      'createQuestion',
      { question: question({ choices: [choice('c0', 'choice-a'), choice('c0', 'choice-b')] }) }
    ],
    ['a field the editor does not own', 'createQuestion', { question: { ...question(), external_id: 'mine' } }]
  ])('refuses %s before anything is read', async (_what, name, payload) => {
    expect(await run(name, payload)).toMatchObject({ type: 'failure', status: 400 });
    for (const mock of Object.values(writer)) expect(mock).not.toHaveBeenCalled();
  });
});

describe('publishing a question', () => {
  const PUBLISH = { id: QUESTION_ID, draft: false };

  it.each([
    ['published', false, false],
    ['publishedHidden', false, true],
    ['unpublished', true, false]
  ])('tells it is %s, over the version just read', async (notice, draft, categoryDraft) => {
    writer.getQuestion.mockResolvedValue(questionRead({ categoryDraft }));
    writer.setQuestionDraft.mockResolvedValue({ type: 'saved', version: NEW_VERSION });
    expect(await run('setQuestionDraft', { id: QUESTION_ID, draft })).toEqual({
      type: 'success',
      status: 200,
      data: { type: 'done', notice, id: QUESTION_ID }
    });
    expect(writer.setQuestionDraft).toHaveBeenCalledExactlyOnceWith(QUESTION_ID, draft, VERSION);
  });

  it('is made once more over the new version after a change in between', async () => {
    writer.getQuestion
      .mockResolvedValueOnce(questionRead())
      .mockResolvedValueOnce(questionRead({ version: NEW_VERSION }));
    writer.setQuestionDraft.mockResolvedValueOnce({ type: 'changed' }).mockResolvedValueOnce({ type: 'saved' });
    expect(await run('setQuestionDraft', PUBLISH)).toMatchObject({ data: { type: 'done' } });
    expect(writer.setQuestionDraft.mock.calls).toEqual([
      [QUESTION_ID, false, VERSION],
      [QUESTION_ID, false, NEW_VERSION]
    ]);
  });

  it('is refused as changed after a second change', async () => {
    writer.setQuestionDraft.mockResolvedValue({ type: 'changed' });
    expect(await run('setQuestionDraft', PUBLISH)).toMatchObject({ status: 409, data: { type: 'changed' } });
    expect(writer.setQuestionDraft).toHaveBeenCalledTimes(2);
  });

  it('passes on what the database finds lacking', async () => {
    const reasons = [{ code: 'nameMissing', locales: ['fi'] }];
    writer.setQuestionDraft.mockResolvedValue({ type: 'notReady', reasons });
    expect(await run('setQuestionDraft', PUBLISH)).toMatchObject({ status: 422, data: { type: 'notReady', reasons } });
    expect(writer.setQuestionDraft).toHaveBeenCalledOnce();
  });

  it('keeps the status of a refused write and of a failed read', async () => {
    writer.setQuestionDraft
      .mockResolvedValueOnce({ type: 'forbidden' })
      .mockResolvedValueOnce({ type: 'invalid' })
      .mockResolvedValueOnce({ type: 'failure' });
    expect(await run('setQuestionDraft', PUBLISH)).toMatchObject({ status: 403 });
    expect(await run('setQuestionDraft', PUBLISH)).toMatchObject({ status: 400 });
    expect(await run('setQuestionDraft', PUBLISH)).toMatchObject({ status: 500 });
    writer.getQuestion.mockResolvedValueOnce({ type: 'failure' }).mockResolvedValueOnce({ type: 'not-found' });
    expect(await run('setQuestionDraft', PUBLISH)).toMatchObject({ status: 500 });
    expect(await run('setQuestionDraft', PUBLISH)).toMatchObject({ status: 404, data: { reason: 'not-found' } });
  });
});

describe('publishing a category', () => {
  const QUESTIONS = [
    { id: QUESTION_ID, draft: false },
    { id: OTHER_QUESTION_ID, draft: true }
  ];

  it.each([
    ['categoryPublished', false],
    ['categoryUnpublished', true]
  ])('tells it is %s and how many of its questions are not drafts, which stay as they are', async (notice, draft) => {
    writer.getQuestionCategory.mockResolvedValue(categoryRead(storedCategory(), QUESTIONS));
    writer.setQuestionCategoryDraft.mockResolvedValue({ type: 'saved', version: NEW_VERSION });
    expect(await run('setQuestionCategoryDraft', { id: CATEGORY_ID, draft })).toMatchObject({
      data: { type: 'done', notice, id: CATEGORY_ID, count: 1 }
    });
    expect(writer.setQuestionCategoryDraft).toHaveBeenCalledWith(CATEGORY_ID, draft, VERSION);
    expect(writer.setQuestionDraft).not.toHaveBeenCalled();
  });

  it('is refused with the questions that lack something, and as changed after a second change', async () => {
    const payload = { id: CATEGORY_ID, draft: false };
    const reasons = [{ code: 'questionsNotReady', questionIds: [QUESTION_ID] }];
    writer.setQuestionCategoryDraft.mockResolvedValueOnce({ type: 'notReady', reasons });
    expect(await run('setQuestionCategoryDraft', payload)).toMatchObject({ status: 422, data: { reasons } });
    writer.setQuestionCategoryDraft.mockReset().mockResolvedValue({ type: 'changed' });
    expect(await run('setQuestionCategoryDraft', payload)).toMatchObject({ status: 409, data: { type: 'changed' } });
    expect(writer.setQuestionCategoryDraft).toHaveBeenCalledTimes(2);
  });
});

describe('deleting', () => {
  it.each([
    ['deleteQuestion', 'questionDeleted', writer.deleteQuestion],
    ['deleteQuestionCategory', 'categoryDeleted', writer.deleteQuestionCategory]
  ] as const)('%s tells it is done, or why not', async (name, notice, call) => {
    call.mockResolvedValueOnce({ type: 'deleted' });
    expect(await run(name, { id: QUESTION_ID })).toMatchObject({ data: { type: 'done', notice, id: QUESTION_ID } });
    expect(call).toHaveBeenCalledWith(QUESTION_ID);
    for (const [type, status] of [
      ['not-found', 404],
      ['forbidden', 403],
      ['failure', 500]
    ]) {
      call.mockResolvedValueOnce({ type });
      expect(await run(name, { id: QUESTION_ID })).toMatchObject({ type: 'failure', status });
    }
  });

  it('deletes several questions in one write, or tells why not', async () => {
    const ids = [QUESTION_ID, OTHER_QUESTION_ID];
    writer.deleteQuestions.mockResolvedValueOnce({ type: 'deleted' });
    expect(await run('deleteQuestions', { ids })).toMatchObject({ data: { type: 'done', notice: 'questionsDeleted' } });
    expect(writer.deleteQuestions.mock.calls).toEqual([[ids]]);
    for (const [type, status] of [
      ['not-found', 404],
      ['forbidden', 403],
      ['failure', 500]
    ]) {
      writer.deleteQuestions.mockResolvedValueOnce({ type });
      expect(await run('deleteQuestions', { ids })).toMatchObject({ type: 'failure', status });
    }
  });

  it('refuses a category that still holds questions', async () => {
    writer.deleteQuestionCategory.mockResolvedValue({ type: 'inUse' });
    expect(await run('deleteQuestionCategory', { id: CATEGORY_ID })).toMatchObject({
      status: 422,
      data: { type: 'refused', reason: 'inUse' }
    });
  });
});

describe('reordering', () => {
  const ORDER = [{ category_id: CATEGORY_ID, question_ids: [QUESTION_ID, OTHER_QUESTION_ID] }];

  it('saves the order given', async () => {
    writer.reorderQuestions.mockResolvedValue({ type: 'saved' });
    expect(await run('reorderQuestions', { order: ORDER })).toMatchObject({ data: { type: 'reordered' } });
    expect(writer.reorderQuestions).toHaveBeenCalledExactlyOnceWith(ORDER, { moved: [], confirmed: false });
  });

  it('asks before a move that changes what stored answers are used for, naming their number', async () => {
    writer.reorderQuestions.mockResolvedValue({ type: 'unconfirmed' });
    const moved = [{ id: QUESTION_ID, from: CATEGORY_ID }];
    expect(await run('reorderQuestions', { order: ORDER, moved })).toMatchObject({
      status: 409,
      data: { type: 'confirm', total: 4 }
    });
    writer.reorderQuestions.mockResolvedValue({ type: 'saved' });
    await run('reorderQuestions', { order: ORDER, moved, confirmed: true });
    expect(writer.reorderQuestions).toHaveBeenLastCalledWith(ORDER, { moved, confirmed: true });
  });

  it.each([
    ['stale', 409],
    ['forbidden', 403],
    ['invalid', 400],
    ['failure', 500]
  ])('answers %s with %i', async (type, status) => {
    writer.reorderQuestions.mockResolvedValue({ type });
    expect(await run('reorderQuestions', { order: ORDER })).toMatchObject({ type: 'failure', status });
  });
});

describe('duplicating a question', () => {
  it('stores a copy after the question, and says when its media was left out', async () => {
    const stored = { id: QUESTION_ID, name: { en: 'Tax' }, type: 'text', custom_data: { hero: {}, placeholder: 'x' } };
    writer.getQuestion.mockResolvedValue({ ...questionRead(), question: stored });
    writer.createQuestion.mockResolvedValue({ type: 'created', id: OTHER_QUESTION_ID });
    expect(await run('duplicateQuestion', { id: QUESTION_ID })).toMatchObject({
      data: { type: 'created', id: OTHER_QUESTION_ID, isMediaLeftOut: true }
    });
    expect(writer.createQuestion).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ name: { en: 'Tax (copy, en)' }, custom_data: { placeholder: 'x' } }),
      { after: QUESTION_ID }
    );
  });

  it('answers what the read and the write refuse', async () => {
    writer.getQuestion.mockResolvedValueOnce({ type: 'not-found' });
    expect(await run('duplicateQuestion', { id: QUESTION_ID })).toMatchObject({ type: 'failure', status: 404 });
    writer.createQuestion.mockResolvedValue({ type: 'forbidden' });
    expect(await run('duplicateQuestion', { id: QUESTION_ID })).toMatchObject({ type: 'failure', status: 403 });
  });
});

describe('adding a category', () => {
  beforeEach(() => writer.createQuestionCategory.mockResolvedValue({ type: 'created', id: CATEGORY_ID }));

  it('stores the texts there are, and every one of a scope that names none', async () => {
    const payload = { category: category({ short_name: { en: 'Eco', fi: ' ' }, election_ids: [ELECTION_ID] }) };
    expect(await run('createQuestionCategory', payload)).toMatchObject({ data: { type: 'created', id: CATEGORY_ID } });
    expect(writer.createQuestionCategory).toHaveBeenCalledExactlyOnceWith({
      name: { en: 'Economy', fi: 'Talous', sv: 'Ekonomi' },
      short_name: { en: 'Eco' },
      info: null,
      category_type: 'opinion',
      election_ids: [ELECTION_ID],
      constituency_ids: null,
      entity_type: null
    });
  });

  it("stores the texts of the project's languages alone", async () => {
    await inProject('fi', ['fi', 'en'], () => run('createQuestionCategory', { category: category() }));
    expect(writer.createQuestionCategory.mock.calls[0][0].name).toEqual({ en: 'Economy', fi: 'Talous' });
  });

  it('is refused with the fields that are wrong and what was given', async () => {
    const wrong = category({ name: { en: ' ' }, category_type: 'default', election_ids: [FOREIGN_ID] });
    expect(await run('createQuestionCategory', { category: wrong })).toMatchObject({
      status: 422,
      data: {
        type: 'invalid',
        errors: [
          { field: 'name', code: 'nameMissing' },
          { field: 'category_type', code: 'invalidType' },
          { field: 'scope', code: 'unknownScope' }
        ]
      }
    });
    expect(writer.createQuestionCategory).not.toHaveBeenCalled();
  });

  it('writes nothing when the elections cannot be read, and keeps the status of a refused write', async () => {
    writer.listScopeExternalIds.mockResolvedValueOnce({ type: 'failure' });
    expect(await run('createQuestionCategory', { category: category() })).toMatchObject({ status: 500 });
    expect(writer.createQuestionCategory).not.toHaveBeenCalled();
    writer.createQuestionCategory
      .mockResolvedValueOnce({ type: 'forbidden' })
      .mockResolvedValueOnce({ type: 'invalid' })
      .mockResolvedValueOnce({ type: 'failure' });
    expect(await run('createQuestionCategory', { category: category() })).toMatchObject({ status: 403 });
    expect(await run('createQuestionCategory', { category: category() })).toMatchObject({ status: 400 });
    expect(await run('createQuestionCategory', { category: category() })).toMatchObject({ status: 500 });
  });
});

describe('saving a category', () => {
  function save(overrides: Record<string, unknown> = {}, rest: Record<string, unknown> = {}) {
    const payload = { id: CATEGORY_ID, expectedVersion: VERSION, category: category(overrides), ...rest };
    return run('saveQuestionCategory', payload);
  }
  const RENAMED = { name: { en: 'Economy', fi: 'Talous ja työ', sv: 'Ekonomi' } };

  beforeEach(() => writer.saveQuestionCategory.mockResolvedValue({ type: 'saved', version: NEW_VERSION }));

  it('writes only what changed over the version given, and keeps the texts of other languages', async () => {
    const result = await save({ ...RENAMED, category_type: 'info', election_ids: [ELECTION_ID] }, { confirmed: true });
    expect(result).toMatchObject({ data: { type: 'saved', version: NEW_VERSION } });
    expect(writer.saveQuestionCategory).toHaveBeenCalledExactlyOnceWith(
      CATEGORY_ID,
      {
        name: { ...RENAMED.name, da: 'Økonomi' },
        category_type: 'info',
        election_ids: [ELECTION_ID]
      },
      VERSION,
      { confirmed: true }
    );
  });

  it('writes nothing when nothing changed', async () => {
    expect(await save()).toMatchObject({ data: { type: 'saved', version: VERSION } });
    expect(writer.saveQuestionCategory).not.toHaveBeenCalled();
  });

  it('is refused with the category as it now is when it changed before or during the save', async () => {
    const current = storedCategory({ updated_at: NEW_VERSION });
    writer.getQuestionCategory.mockResolvedValueOnce(categoryRead(current));
    expect(await save(RENAMED)).toMatchObject({ status: 409, data: { type: 'changed', current } });
    expect(writer.saveQuestionCategory).not.toHaveBeenCalled();

    writer.getQuestionCategory.mockResolvedValueOnce(categoryRead()).mockResolvedValueOnce(categoryRead(current));
    writer.saveQuestionCategory.mockResolvedValue({ type: 'changed' });
    expect(await save(RENAMED)).toMatchObject({ status: 409, data: { type: 'changed', current } });
  });

  it('asks for a confirmation when the database does, with the number of answers it touches', async () => {
    writer.getQuestionCategory.mockResolvedValue(
      categoryRead(storedCategory(), [{ id: QUESTION_ID }, { id: OTHER_QUESTION_ID }])
    );
    writer.saveQuestionCategory.mockResolvedValue({ type: 'unconfirmed' });
    expect(await save({ category_type: 'info' })).toMatchObject({ status: 409, data: { type: 'confirm', total: 6 } });
    expect(writer.saveQuestionCategory.mock.calls[0][3]).toEqual({ confirmed: false });
    writer.getQuestionAnswerCounts.mockResolvedValue({ type: 'failure' });
    expect(await save({ category_type: 'info' })).toMatchObject({ data: { type: 'confirm', total: null } });
  });

  it('names the questions the database finds lacking', async () => {
    const reasons = [{ code: 'questionsNotReady', questionIds: [QUESTION_ID] }];
    writer.getQuestionCategory.mockResolvedValue(
      categoryRead(storedCategory(), [{ id: QUESTION_ID, name: { en: 'Taxes' } }, { id: OTHER_QUESTION_ID }])
    );
    writer.saveQuestionCategory.mockResolvedValue({ type: 'notReady', reasons });
    expect(await save(RENAMED)).toMatchObject({
      status: 422,
      data: { type: 'notReady', reasons, questionNames: { [QUESTION_ID]: { en: 'Taxes' } } }
    });
  });

  it('keeps the status of a refused write and of a failed read', async () => {
    writer.saveQuestionCategory
      .mockResolvedValueOnce({ type: 'forbidden' })
      .mockResolvedValueOnce({ type: 'invalid' })
      .mockResolvedValueOnce({ type: 'failure' });
    expect(await save(RENAMED)).toMatchObject({ status: 403 });
    expect(await save(RENAMED)).toMatchObject({ status: 400 });
    expect(await save(RENAMED)).toMatchObject({ status: 500 });
    writer.getQuestionCategory.mockResolvedValueOnce({ type: 'not-found' }).mockResolvedValueOnce({ type: 'failure' });
    expect(await save(RENAMED)).toMatchObject({ status: 404 });
    expect(await save(RENAMED)).toMatchObject({ status: 500 });
    writer.listScopeExternalIds.mockResolvedValue({ type: 'failure' });
    expect(await save(RENAMED)).toMatchObject({ status: 500 });
  });
});

describe('adding a question', () => {
  beforeEach(() => {
    writer.listQuestionCategories.mockResolvedValue({ type: 'success', categories: [storedCategory()] });
    writer.createQuestion.mockResolvedValue({ type: 'created', id: QUESTION_ID });
  });

  it('stores its contents and answers its id', async () => {
    expect(await run('createQuestion', { question: question() })).toMatchObject({ data: { id: QUESTION_ID } });
    expect(writer.createQuestion).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ type: 'text', category_id: CATEGORY_ID, name: texts('Taxes', POOL) })
    );
  });

  it('requires the name in the default language of the project asked', async () => {
    for (const [locale, other] of [
      ['fi', 'en'],
      ['en', 'fi']
    ]) {
      const payload = { question: question({ name: { [other]: 'Taxes' } }) };
      expect(await inProject(locale, null, () => run('createQuestion', payload))).toMatchObject({
        status: 422,
        data: { errors: [{ field: 'name', code: 'nameMissing', params: { language: locale } }] }
      });
    }
    expect(writer.createQuestion).not.toHaveBeenCalled();
  });

  it('writes nothing when the elections cannot be read, and keeps the status of a refused write', async () => {
    writer.listScopeExternalIds.mockResolvedValueOnce({ type: 'failure' });
    expect(await run('createQuestion', { question: question() })).toMatchObject({ status: 500 });
    expect(writer.createQuestion).not.toHaveBeenCalled();
    writer.createQuestion.mockResolvedValueOnce({ type: 'forbidden' });
    expect(await run('createQuestion', { question: question() })).toMatchObject({
      status: 403,
      data: { type: 'refused', reason: 'forbidden' }
    });
  });
});

/** A text in each of the given languages. */
function texts(text: string, locales: ReadonlyArray<string>): Record<string, string> {
  return Object.fromEntries(locales.map((locale) => [locale, `${text} ${locale}`]));
}

/** The contents of the stored category as its form holds them. */
function category(overrides: Record<string, unknown> = {}) {
  return {
    name: { en: 'Economy', fi: 'Talous', sv: 'Ekonomi' },
    short_name: {},
    info: {},
    category_type: 'opinion',
    election_ids: [],
    constituency_ids: [],
    entity_type: [],
    ...overrides
  };
}

function choice(key: string, id: string) {
  return { key, id, label: texts('Yes', POOL), value: '' };
}

function question(overrides: Record<string, unknown> = {}) {
  return {
    name: texts('Taxes', POOL),
    short_name: {},
    info: {},
    type: 'text',
    category_id: CATEGORY_ID,
    choices: [],
    settings: { maxlength: '' },
    allowOpen: true,
    required: true,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    ...overrides
  };
}
