/**
 * The questions list's load: no read for a user the protected layout does not admit; for an admitted admin the project's categories and questions as the writer read them, the answer counts as a plain object, the parsed filter query, and the elections with their constituency ids and the constituencies in the request locale. A counts failure keeps the list; a rows failure answers `error` without throwing.
 *
 * The publish actions: each runs the admin gate before the form is read, refuses malformed input with 400 before any read, re-reads the row and re-checks readiness before a publish, writes with the version it just read, retries once after a `changed` and then refuses, and answers every outcome as a code.
 *
 * The reorder action: runs the admin gate before the form is read, refuses an `order` field that is missing, not JSON or not a reorder payload with 400 `invalid` before any write, and answers the writer's outcome as a code: saved as `reordered`, stale with 409, forbidden with 403, invalid with 400 and a failure with 500 `failed`.
 *
 * The delete actions: each runs the admin gate before the form is read, refuses a malformed id with 400 before any write, and answers the writer's outcome as a code; a category that still holds questions is refused as `notEmpty` with 422.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const readQuestionManagement = vi.fn();
  const questionAnswerCounts = vi.fn();
  const getElectionData = vi.fn();
  const getConstituencyData = vi.fn();
  const getQuestion = vi.fn();
  const getQuestionCategory = vi.fn();
  const setQuestionDraft = vi.fn();
  const setCategoryDraft = vi.fn();
  const deleteQuestion = vi.fn();
  const deleteQuestionCategory = vi.fn();
  const reorderQuestions = vi.fn();
  const requireAdminIdentity = vi.fn();
  return {
    readQuestionManagement,
    questionAnswerCounts,
    getElectionData,
    getConstituencyData,
    getQuestion,
    getQuestionCategory,
    setQuestionDraft,
    setCategoryDraft,
    deleteQuestion,
    deleteQuestionCategory,
    reorderQuestions,
    requireAdminIdentity,
    createAdminWriter: vi.fn(() => ({
      readQuestionManagement,
      questionAnswerCounts,
      getQuestion,
      getQuestionCategory,
      setQuestionDraft,
      setCategoryDraft,
      deleteQuestion,
      deleteQuestionCategory,
      reorderQuestions
    })),
    createDataProvider: vi.fn(() => ({ getElectionData, getConstituencyData }))
  };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));
vi.mock('#lib/api/dataProvider.ts', () => ({ createDataProvider: mocks.createDataProvider }));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({ requireAdminIdentity: mocks.requireAdminIdentity }));
vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getLocale: () => 'fi'
}));

const { actions, load } = await import('./+page.server');
const { setDefaultLocale, setProjectLocales } = await import('#lib/i18n/init.ts');
const { runInI18nScope } = await import('#lib/server/i18n/requestScope.ts');

/** Run a callback inside an i18n scope holding a project's default and offered locales. */
function inProject<TResult>(defaultLocale: string, locales: Array<string> | null, callback: () => TResult): TResult {
  return runInI18nScope({ overrides: {} }, () => {
    setDefaultLocale(defaultLocale);
    setProjectLocales(locales);
    return callback();
  });
}

const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
const QUESTION_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_QUESTION_ID = '33333333-3333-4333-8333-333333333333';
const ELECTION_ID = '44444444-4444-4444-8444-444444444444';
const GROUP_ID = '55555555-5555-4555-8555-555555555555';
const CONSTITUENCY_ID = '66666666-6666-4666-8666-666666666666';
const OTHER_CONSTITUENCY_ID = '77777777-7777-4777-8777-777777777777';
const VERSION = '2026-12-05T10:00:00.123456+00:00';

const CATEGORIES = [{ id: CATEGORY_ID, updated_at: VERSION, draft: true, name: { en: 'Economy' } }];
const QUESTIONS = [
  { id: QUESTION_ID, category_id: CATEGORY_ID, updated_at: VERSION, draft: false, name: { en: 'Taxes' } },
  { id: OTHER_QUESTION_ID, category_id: CATEGORY_ID, updated_at: VERSION, draft: true, name: { en: 'Roads' } }
];
const COUNTS = new Map([[QUESTION_ID, { candidates: 3, organizations: 1 }]]);

const ELECTIONS = [{ id: ELECTION_ID, name: 'Kuntavaalit', constituencyGroupIds: [GROUP_ID] }];
const CONSTITUENCIES = {
  groups: [{ id: GROUP_ID, name: 'Kunnat', constituencyIds: [CONSTITUENCY_ID, OTHER_CONSTITUENCY_ID] }],
  constituencies: [
    { id: CONSTITUENCY_ID, name: 'Helsinki' },
    { id: OTHER_CONSTITUENCY_ID, name: 'Espoo' }
  ]
};

const DEFAULT_QUERY = { election: null, constituency: null, entityType: null, categoryType: null, status: null };

function runLoad(admitted = true, search = '') {
  const event = {
    fetch,
    locals: {},
    parent: async () => ({ admitted }),
    url: new URL(`http://localhost/admin/questions${search}`)
  };
  return load(event as unknown as Parameters<typeof load>[0]);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.readQuestionManagement.mockResolvedValue({ type: 'success', categories: CATEGORIES, questions: QUESTIONS });
  mocks.questionAnswerCounts.mockResolvedValue({ type: 'success', counts: COUNTS });
  mocks.getElectionData.mockResolvedValue(ELECTIONS);
  mocks.getConstituencyData.mockResolvedValue(CONSTITUENCIES);
  for (const mock of [
    mocks.getQuestion,
    mocks.getQuestionCategory,
    mocks.setQuestionDraft,
    mocks.setCategoryDraft,
    mocks.deleteQuestion,
    mocks.deleteQuestionCategory,
    mocks.reorderQuestions,
    mocks.requireAdminIdentity
  ])
    mock.mockReset();
  mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'allowed' });
});

describe('questions list load', () => {
  it('not admitted → no call and no data', async () => {
    const data = await runLoad(false, '?status=draft');
    expect(data).toEqual({
      query: { ...DEFAULT_QUERY, status: 'draft' },
      categories: [],
      questions: [],
      counts: null,
      elections: [],
      constituencies: [],
      created: null,
      error: false
    });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
    expect(mocks.createDataProvider).not.toHaveBeenCalled();
    expect(mocks.readQuestionManagement).not.toHaveBeenCalled();
    expect(mocks.questionAnswerCounts).not.toHaveBeenCalled();
  });

  it('passes the rows through untouched and the counts as a plain object', async () => {
    const data = await runLoad();
    expect(data.categories).toBe(CATEGORIES);
    expect(data.questions).toBe(QUESTIONS);
    expect(data.questions[0].updated_at).toBe(VERSION);
    expect(data.counts).toEqual({ [QUESTION_ID]: { candidates: 3, organizations: 1 } });
    expect(data.counts).not.toBeInstanceOf(Map);
    expect(data.error).toBe(false);
    expect(mocks.readQuestionManagement).toHaveBeenCalledTimes(1);
    expect(mocks.questionAnswerCounts).toHaveBeenCalledTimes(1);
  });

  it('counts failure keeps the list', async () => {
    mocks.questionAnswerCounts.mockResolvedValue({ type: 'failure' });
    const data = await runLoad();
    expect(data.counts).toBeNull();
    expect(data.categories).toBe(CATEGORIES);
    expect(data.questions).toBe(QUESTIONS);
    expect(data.error).toBe(false);
  });

  it('rows failure → error without throwing', async () => {
    mocks.readQuestionManagement.mockResolvedValue({ type: 'failure' });
    const data = await runLoad();
    expect(data.error).toBe(true);
    expect(data.categories).toEqual([]);
    expect(data.questions).toEqual([]);
  });

  it('parses the query from the URL and drops a hostile value to the default', async () => {
    expect((await runLoad(true, '?status=x')).query).toEqual(DEFAULT_QUERY);
    expect((await runLoad(true, `?status=hidden&election=${ELECTION_ID.toUpperCase()}`)).query).toEqual({
      ...DEFAULT_QUERY,
      status: 'hidden',
      election: ELECTION_ID
    });
  });

  it('gives each election its constituency ids and reads names in the request locale', async () => {
    const data = await runLoad();
    expect(data.elections).toEqual([
      { id: ELECTION_ID, name: 'Kuntavaalit', constituencyIds: [CONSTITUENCY_ID, OTHER_CONSTITUENCY_ID] }
    ]);
    expect(data.constituencies).toEqual([
      { id: CONSTITUENCY_ID, name: 'Helsinki' },
      { id: OTHER_CONSTITUENCY_ID, name: 'Espoo' }
    ]);
    expect(mocks.getElectionData).toHaveBeenCalledWith({ locale: 'fi' });
    expect(mocks.getConstituencyData).toHaveBeenCalledWith({ locale: 'fi' });
  });

  it('names a just-created category from `created`, by its default-locale name', async () => {
    expect((await runLoad(true, `?created=${CATEGORY_ID}`)).created).toEqual({ id: CATEGORY_ID, name: 'Economy' });
  });

  it("names a just-created category in the requesting project's default locale", async () => {
    mocks.readQuestionManagement.mockResolvedValue({
      type: 'success',
      categories: [{ ...CATEGORIES[0], name: { en: 'Economy', fi: 'Talous' } }],
      questions: QUESTIONS
    });
    const search = `?created=${CATEGORY_ID}`;
    expect((await inProject('fi', ['fi', 'en'], () => runLoad(true, search))).created?.name).toBe('Talous');
    expect((await inProject('en', null, () => runLoad(true, search))).created?.name).toBe('Economy');
  });

  it('ignores a `created` that is absent, malformed or not one of the loaded categories', async () => {
    for (const search of [
      '',
      '?created=',
      '?created=not-a-uuid',
      `?created=${QUESTION_ID}`,
      `?created= ${CATEGORY_ID}`
    ])
      expect((await runLoad(true, search)).created).toBeNull();
    expect((await runLoad(false, `?created=${CATEGORY_ID}`)).created).toBeNull();
  });

  it('a failed election or constituency read leaves the filters empty and keeps the list', async () => {
    mocks.getConstituencyData.mockRejectedValue(new Error('down'));
    const data = await runLoad();
    expect(data.elections).toEqual([]);
    expect(data.constituencies).toEqual([]);
    expect(data.questions).toBe(QUESTIONS);
    expect(data.error).toBe(false);
  });
});

/** A text in every locale the application ships messages for, so a row is ready in any project locale. */
function everywhere(text: string): Record<string, string> {
  return Object.fromEntries(['da', 'en', 'et', 'fi', 'fr', 'lb', 'sv'].map((locale) => [locale, text]));
}

const OTHER_VERSION = '2026-12-05T10:05:00.654321+00:00';

function storedCategory(overrides: Record<string, unknown> = {}) {
  return {
    id: CATEGORY_ID,
    updated_at: VERSION,
    draft: true,
    name: everywhere('Economy'),
    short_name: null,
    info: null,
    ...overrides
  };
}

function storedQuestion(overrides: Record<string, unknown> = {}) {
  return {
    id: QUESTION_ID,
    category_id: CATEGORY_ID,
    updated_at: VERSION,
    draft: true,
    type: 'boolean',
    choices: null,
    name: everywhere('Taxes'),
    short_name: null,
    info: null,
    ...overrides
  };
}

type ActionName = 'setQuestionDraft' | 'setCategoryDraft' | 'deleteQuestion' | 'deleteCategory' | 'reorder';

/** Post one of the actions with the given fields, recording when the gate runs and when the form is read. */
async function post(name: ActionName, fields: Record<string, string>, order: Array<string> = []) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const event = {
    fetch,
    locals: {},
    request: {
      formData: async () => {
        order.push('formData');
        return form;
      }
    }
  };
  return actions[name](event as unknown as Parameters<(typeof actions)[ActionName]>[0]);
}

function questionRead(question = storedQuestion(), category = storedCategory()) {
  return { type: 'success', question, category };
}

function categoryRead(category = storedCategory(), questions: Array<unknown> = []) {
  return { type: 'success', category, questions };
}

describe('the publish actions', () => {
  it.each<[ActionName, string]>([
    ['setQuestionDraft', QUESTION_ID],
    ['setCategoryDraft', CATEGORY_ID]
  ])('%s runs the admin gate before the form is read and answers 401 without reading it', async (name, id) => {
    const order: Array<string> = [];
    mocks.requireAdminIdentity.mockImplementation(async () => {
      order.push('gate');
      return { outcome: 'unauthenticated' };
    });
    expect(await post(name, { id, draft: 'false' }, order)).toMatchObject({ status: 401 });
    expect(order).toEqual(['gate']);
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });

  it.each<[string, ActionName, Record<string, string>]>([
    ['no id', 'setQuestionDraft', { draft: 'false' }],
    ['a non-uuid id', 'setQuestionDraft', { id: 'q1', draft: 'false' }],
    ['a draft value that is not a boolean text', 'setQuestionDraft', { id: QUESTION_ID, draft: 'yes' }],
    ['no draft value', 'setCategoryDraft', { id: CATEGORY_ID }],
    ['a non-uuid category id', 'setCategoryDraft', { id: 'c1', draft: 'true' }]
  ])('refuses %s with 400 before any read', async (_label, name, fields) => {
    expect(await post(name, fields)).toMatchObject({ status: 400, data: { type: 'error' } });
    expect(mocks.getQuestion).not.toHaveBeenCalled();
    expect(mocks.getQuestionCategory).not.toHaveBeenCalled();
  });

  it('answers 404 refused not-found for a question or category the admin cannot see', async () => {
    mocks.getQuestion.mockResolvedValue({ type: 'not-found' });
    mocks.getQuestionCategory.mockResolvedValue({ type: 'not-found' });
    for (const [name, id] of [
      ['setQuestionDraft', QUESTION_ID],
      ['setCategoryDraft', CATEGORY_ID]
    ] as const)
      expect(await post(name, { id, draft: 'false' })).toMatchObject({
        status: 404,
        data: { type: 'refused', reason: 'not-found' }
      });
    expect(mocks.setQuestionDraft).not.toHaveBeenCalled();
    expect(mocks.setCategoryDraft).not.toHaveBeenCalled();
  });

  it('refuses to publish a question that is not ready with its reason codes, and writes nothing', async () => {
    mocks.getQuestion.mockResolvedValue(questionRead(storedQuestion({ name: { en: 'Taxes' } })));
    const answer = await post('setQuestionDraft', { id: QUESTION_ID, draft: 'false' });
    expect(answer).toMatchObject({ status: 422, data: { type: 'notReady' } });
    const reasons = (answer as { data: { reasons: Array<{ code: string; locales?: Array<string> }> } }).data.reasons;
    expect(reasons.map(({ code }) => code)).toEqual(['nameMissing']);
    expect(reasons[0].locales?.length).toBeGreaterThan(0);
    expect(reasons[0].locales).not.toContain('en');
    expect(mocks.setQuestionDraft).not.toHaveBeenCalled();
  });

  it("demands a question's name in exactly the requesting project's locales", async () => {
    mocks.getQuestion.mockResolvedValue(questionRead(storedQuestion({ name: { fi: 'Verot', en: 'Taxes' } })));
    mocks.setQuestionDraft.mockResolvedValue({ type: 'saved', version: OTHER_VERSION });
    const fields = { id: QUESTION_ID, draft: 'false' };
    expect(await inProject('fi', ['fi', 'en'], () => post('setQuestionDraft', fields))).toMatchObject({
      type: 'done',
      notice: 'publishedHidden'
    });
    expect(await inProject('en', null, () => post('setQuestionDraft', fields))).toMatchObject({
      status: 422,
      data: { type: 'notReady', reasons: [{ code: 'nameMissing', locales: ['sv'] }] }
    });
  });

  it('publishes a ready question with the version it just read and answers published', async () => {
    mocks.getQuestion.mockResolvedValue(questionRead(storedQuestion(), storedCategory({ draft: false })));
    mocks.setQuestionDraft.mockResolvedValue({ type: 'saved', version: OTHER_VERSION });
    expect(await post('setQuestionDraft', { id: QUESTION_ID, draft: 'false', version: OTHER_VERSION })).toEqual({
      type: 'done',
      notice: 'published',
      id: QUESTION_ID
    });
    expect(mocks.setQuestionDraft).toHaveBeenCalledWith(QUESTION_ID, false, VERSION);
  });

  it('answers publishedHidden when the published question is in a draft category', async () => {
    mocks.getQuestion.mockResolvedValue(questionRead());
    mocks.setQuestionDraft.mockResolvedValue({ type: 'saved', version: OTHER_VERSION });
    expect(await post('setQuestionDraft', { id: QUESTION_ID, draft: 'false' })).toEqual({
      type: 'done',
      notice: 'publishedHidden',
      id: QUESTION_ID
    });
  });

  it('unpublishes a question that is not ready, since unpublishing needs no readiness', async () => {
    mocks.getQuestion.mockResolvedValue(questionRead(storedQuestion({ draft: false, name: { en: 'Taxes' } })));
    mocks.setQuestionDraft.mockResolvedValue({ type: 'saved', version: OTHER_VERSION });
    expect(await post('setQuestionDraft', { id: QUESTION_ID, draft: 'true' })).toEqual({
      type: 'done',
      notice: 'unpublished',
      id: QUESTION_ID
    });
    expect(mocks.setQuestionDraft).toHaveBeenCalledWith(QUESTION_ID, true, VERSION);
  });

  it('after one changed, reads the row again and writes with the new version', async () => {
    mocks.getQuestion
      .mockResolvedValueOnce(questionRead())
      .mockResolvedValueOnce(questionRead(storedQuestion({ updated_at: OTHER_VERSION })));
    mocks.setQuestionDraft
      .mockResolvedValueOnce({ type: 'changed' })
      .mockResolvedValueOnce({ type: 'saved', version: OTHER_VERSION });
    expect(await post('setQuestionDraft', { id: QUESTION_ID, draft: 'false' })).toMatchObject({ type: 'done' });
    expect(mocks.getQuestion).toHaveBeenCalledTimes(2);
    expect(mocks.setQuestionDraft.mock.calls).toEqual([
      [QUESTION_ID, false, VERSION],
      [QUESTION_ID, false, OTHER_VERSION]
    ]);
  });

  it('re-checks readiness on the second read: a row made unready meanwhile is refused', async () => {
    mocks.getQuestion
      .mockResolvedValueOnce(questionRead())
      .mockResolvedValueOnce(questionRead(storedQuestion({ updated_at: OTHER_VERSION, name: { en: 'Taxes' } })));
    mocks.setQuestionDraft.mockResolvedValueOnce({ type: 'changed' });
    expect(await post('setQuestionDraft', { id: QUESTION_ID, draft: 'false' })).toMatchObject({
      status: 422,
      data: { type: 'notReady' }
    });
    expect(mocks.setQuestionDraft).toHaveBeenCalledTimes(1);
  });

  it('answers 409 changed after a second changed', async () => {
    mocks.getQuestion.mockResolvedValue(questionRead());
    mocks.setQuestionDraft.mockResolvedValue({ type: 'changed' });
    expect(await post('setQuestionDraft', { id: QUESTION_ID, draft: 'false' })).toMatchObject({
      status: 409,
      data: { type: 'changed' }
    });
    expect(mocks.setQuestionDraft).toHaveBeenCalledTimes(2);
  });

  it('answers 403 for a forbidden write and 500 for a failed write or read', async () => {
    mocks.getQuestion.mockResolvedValue(questionRead());
    mocks.setQuestionDraft.mockResolvedValueOnce({ type: 'forbidden' });
    expect(await post('setQuestionDraft', { id: QUESTION_ID, draft: 'false' })).toMatchObject({ status: 403 });
    mocks.setQuestionDraft.mockResolvedValueOnce({ type: 'failure' });
    expect(await post('setQuestionDraft', { id: QUESTION_ID, draft: 'false' })).toMatchObject({ status: 500 });
    mocks.getQuestion.mockResolvedValueOnce({ type: 'failure' });
    expect(await post('setQuestionDraft', { id: QUESTION_ID, draft: 'false' })).toMatchObject({ status: 500 });
  });

  it('refuses to publish a category whose non-draft question is not ready, naming it, and writes nothing', async () => {
    mocks.getQuestionCategory.mockResolvedValue(
      categoryRead(storedCategory(), [
        storedQuestion({ id: QUESTION_ID, draft: false, name: { en: 'Taxes' } }),
        storedQuestion({ id: OTHER_QUESTION_ID, draft: true, name: { en: 'Roads' } })
      ])
    );
    const answer = await post('setCategoryDraft', { id: CATEGORY_ID, draft: 'false' });
    expect(answer).toMatchObject({
      status: 422,
      data: { type: 'notReady', reasons: [{ code: 'questionsNotReady', questionIds: [QUESTION_ID] }] }
    });
    expect(mocks.setCategoryDraft).not.toHaveBeenCalled();
  });

  it("demands a category's name in exactly the requesting project's locales", async () => {
    mocks.getQuestionCategory.mockResolvedValue(
      categoryRead(storedCategory({ name: { fi: 'Talous', en: 'Economy' } }))
    );
    mocks.setCategoryDraft.mockResolvedValue({ type: 'saved', version: OTHER_VERSION });
    const fields = { id: CATEGORY_ID, draft: 'false' };
    expect(await inProject('fi', ['fi', 'en'], () => post('setCategoryDraft', fields))).toMatchObject({
      type: 'done',
      notice: 'categoryPublished'
    });
    expect(await inProject('en', null, () => post('setCategoryDraft', fields))).toMatchObject({
      status: 422,
      data: { type: 'notReady', reasons: [{ code: 'nameMissing', locales: ['sv'] }] }
    });
  });

  it('publishes a ready category with the version it read, and counts its non-draft questions', async () => {
    mocks.getQuestionCategory.mockResolvedValue(
      categoryRead(storedCategory(), [
        storedQuestion({ id: QUESTION_ID, draft: false }),
        storedQuestion({ id: OTHER_QUESTION_ID, draft: true, name: { en: 'Roads' } })
      ])
    );
    mocks.setCategoryDraft.mockResolvedValue({ type: 'saved', version: OTHER_VERSION });
    expect(await post('setCategoryDraft', { id: CATEGORY_ID, draft: 'false' })).toEqual({
      type: 'done',
      notice: 'categoryPublished',
      id: CATEGORY_ID,
      count: 1
    });
    expect(mocks.setCategoryDraft).toHaveBeenCalledWith(CATEGORY_ID, false, VERSION);
    expect(mocks.setQuestionDraft).not.toHaveBeenCalled();
  });

  it('unpublishes a category without a readiness check and answers categoryUnpublished', async () => {
    mocks.getQuestionCategory.mockResolvedValue(
      categoryRead(storedCategory({ draft: false, name: { en: 'Economy' } }), [
        storedQuestion({ draft: false, name: { en: 'Taxes' } })
      ])
    );
    mocks.setCategoryDraft.mockResolvedValue({ type: 'saved', version: OTHER_VERSION });
    expect(await post('setCategoryDraft', { id: CATEGORY_ID, draft: 'true' })).toEqual({
      type: 'done',
      notice: 'categoryUnpublished',
      id: CATEGORY_ID,
      count: 1
    });
  });

  it('retries a category write once after changed, then answers 409 changed', async () => {
    mocks.getQuestionCategory.mockResolvedValue(categoryRead());
    mocks.setCategoryDraft.mockResolvedValue({ type: 'changed' });
    expect(await post('setCategoryDraft', { id: CATEGORY_ID, draft: 'false' })).toMatchObject({
      status: 409,
      data: { type: 'changed' }
    });
    expect(mocks.getQuestionCategory).toHaveBeenCalledTimes(2);
    expect(mocks.setCategoryDraft).toHaveBeenCalledTimes(2);
  });
});

describe('the delete actions', () => {
  it.each<[ActionName, string]>([
    ['deleteQuestion', QUESTION_ID],
    ['deleteCategory', CATEGORY_ID]
  ])('%s runs the admin gate before the form is read and answers 401 without reading it', async (name, id) => {
    const order: Array<string> = [];
    mocks.requireAdminIdentity.mockImplementation(async () => {
      order.push('gate');
      return { outcome: 'unauthenticated' };
    });
    expect(await post(name, { id }, order)).toMatchObject({ status: 401 });
    expect(order).toEqual(['gate']);
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });

  it.each<[string, ActionName, Record<string, string>]>([
    ['no question id', 'deleteQuestion', {}],
    ['a non-uuid question id', 'deleteQuestion', { id: 'q1' }],
    ['no category id', 'deleteCategory', {}],
    ['a non-uuid category id', 'deleteCategory', { id: 'c1' }]
  ])('refuses %s with 400 before any write', async (_label, name, fields) => {
    expect(await post(name, fields)).toMatchObject({ status: 400, data: { type: 'error' } });
    expect(mocks.deleteQuestion).not.toHaveBeenCalled();
    expect(mocks.deleteQuestionCategory).not.toHaveBeenCalled();
  });

  it('deletes a question and answers questionDeleted', async () => {
    mocks.deleteQuestion.mockResolvedValue({ type: 'deleted' });
    expect(await post('deleteQuestion', { id: QUESTION_ID })).toEqual({
      type: 'done',
      notice: 'questionDeleted',
      id: QUESTION_ID
    });
    expect(mocks.deleteQuestion).toHaveBeenCalledWith(QUESTION_ID);
  });

  it('deletes a category and answers categoryDeleted', async () => {
    mocks.deleteQuestionCategory.mockResolvedValue({ type: 'deleted' });
    expect(await post('deleteCategory', { id: CATEGORY_ID })).toEqual({
      type: 'done',
      notice: 'categoryDeleted',
      id: CATEGORY_ID
    });
    expect(mocks.deleteQuestionCategory).toHaveBeenCalledWith(CATEGORY_ID);
  });

  it('refuses a category that still holds questions with 422 notEmpty', async () => {
    mocks.deleteQuestionCategory.mockResolvedValue({ type: 'notEmpty' });
    expect(await post('deleteCategory', { id: CATEGORY_ID })).toMatchObject({
      status: 422,
      data: { type: 'refused', reason: 'notEmpty' }
    });
  });

  it.each<[ActionName, string]>([
    ['deleteQuestion', QUESTION_ID],
    ['deleteCategory', CATEGORY_ID]
  ])('%s answers 404 not-found, 403 forbidden and 500 failure', async (name, id) => {
    const writerCall = name === 'deleteQuestion' ? mocks.deleteQuestion : mocks.deleteQuestionCategory;
    writerCall.mockResolvedValueOnce({ type: 'not-found' });
    expect(await post(name, { id })).toMatchObject({ status: 404, data: { type: 'refused', reason: 'not-found' } });
    writerCall.mockResolvedValueOnce({ type: 'forbidden' });
    expect(await post(name, { id })).toMatchObject({ status: 403 });
    writerCall.mockResolvedValueOnce({ type: 'failure' });
    expect(await post(name, { id })).toMatchObject({ status: 500 });
  });
});

describe('the reorder action', () => {
  const ORDER = [{ category_id: CATEGORY_ID, question_ids: [QUESTION_ID, OTHER_QUESTION_ID] }];

  it('runs the admin gate before the form is read and answers 401 without reading it', async () => {
    const order: Array<string> = [];
    mocks.requireAdminIdentity.mockImplementation(async () => {
      order.push('gate');
      return { outcome: 'unauthenticated' };
    });
    expect(await post('reorder', { order: JSON.stringify(ORDER) }, order)).toMatchObject({ status: 401 });
    expect(order).toEqual(['gate']);
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });

  it.each<[string, Record<string, string>]>([
    ['no order', {}],
    ['an order that is not JSON', { order: '[{' }],
    ['an empty order', { order: '[]' }],
    ['a non-uuid category id', { order: JSON.stringify([{ category_id: 'c1', question_ids: [] }]) }],
    ['a non-uuid question id', { order: JSON.stringify([{ category_id: CATEGORY_ID, question_ids: ['q1'] }]) }],
    ['an extra key', { order: JSON.stringify([{ category_id: CATEGORY_ID, question_ids: [], sort_order: 1 }]) }],
    [
      '1001 categories',
      {
        order: JSON.stringify(
          Array.from({ length: 1001 }, (_, index) => ({
            category_id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
            question_ids: []
          }))
        )
      }
    ]
  ])('refuses %s with 400 invalid before any write', async (_label, fields) => {
    expect(await post('reorder', fields)).toMatchObject({ status: 400, data: { type: 'invalid' } });
    expect(mocks.reorderQuestions).not.toHaveBeenCalled();
  });

  it('saves the parsed order and answers reordered', async () => {
    mocks.reorderQuestions.mockResolvedValue({ type: 'saved' });
    expect(await post('reorder', { order: JSON.stringify(ORDER) })).toEqual({ type: 'reordered' });
    expect(mocks.reorderQuestions).toHaveBeenCalledTimes(1);
    expect(mocks.reorderQuestions).toHaveBeenCalledWith(ORDER);
  });

  it.each<[string, number, Record<string, unknown>]>([
    ['stale', 409, { type: 'stale' }],
    ['forbidden', 403, {}],
    ['invalid', 400, { type: 'invalid' }],
    ['failure', 500, { type: 'failed' }]
  ])('answers %s with %d', async (type, status, data) => {
    mocks.reorderQuestions.mockResolvedValue({ type });
    expect(await post('reorder', { order: JSON.stringify(ORDER) })).toMatchObject({ status, data });
  });
});

describe('the export and import actions', () => {
  it('are registered on the page', () => {
    for (const name of ['exportQuestions', 'checkImport', 'commitImport'])
      expect(actions).toHaveProperty(name, expect.any(Function));
  });

  it('run the admin gate before the form is read', async () => {
    const order: Array<string> = [];
    mocks.requireAdminIdentity.mockImplementation(async () => {
      order.push('gate');
      return { outcome: 'forbidden' };
    });
    const form = new FormData();
    const event = {
      fetch,
      locals: {},
      request: {
        formData: async () => {
          order.push('formData');
          return form;
        }
      }
    };
    const registered = actions as unknown as Record<string, (event: unknown) => Promise<unknown>>;
    for (const name of ['exportQuestions', 'checkImport', 'commitImport'])
      expect(await registered[name](event)).toMatchObject({ status: 403 });
    expect(order).toEqual(['gate', 'gate', 'gate']);
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });
});
