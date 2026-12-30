/**
 * The questions list's load: no read for a user the protected layout does not admit; for an admitted admin the project's categories and questions as the writer read them and the answer counts as a plain object, with no read of the URL or of the elections and constituencies. A counts failure keeps the list; a rows failure answers `error` without throwing.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const listQuestionsAndCategories = vi.fn();
  const getQuestionAnswerCounts = vi.fn();
  const listQuestionAiDrafts = vi.fn();
  const getElectionData = vi.fn();
  const getConstituencyData = vi.fn();
  return {
    listQuestionsAndCategories,
    getQuestionAnswerCounts,
    listQuestionAiDrafts,
    getElectionData,
    getConstituencyData,
    createAdminWriter: vi.fn(() => ({
      listQuestionsAndCategories,
      getQuestionAnswerCounts,
      listQuestionAiDrafts
    })),
    createDataProvider: vi.fn(() => ({ getElectionData, getConstituencyData }))
  };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));
vi.mock('#lib/api/dataProvider.ts', () => ({ createDataProvider: mocks.createDataProvider }));
vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getLocale: () => 'fi'
}));

const { load } = await import('./+page.server');

const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
const QUESTION_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_QUESTION_ID = '33333333-3333-4333-8333-333333333333';
const VERSION = '2026-12-05T10:00:00.123456+00:00';

const CATEGORIES = [{ id: CATEGORY_ID, updated_at: VERSION, draft: true, name: { en: 'Economy' } }];
const QUESTIONS = [
  { id: QUESTION_ID, category_id: CATEGORY_ID, updated_at: VERSION, draft: false, name: { en: 'Taxes' } },
  { id: OTHER_QUESTION_ID, category_id: CATEGORY_ID, updated_at: VERSION, draft: true, name: { en: 'Roads' } }
];
const COUNTS = new Map([[QUESTION_ID, { candidates: 3, organizations: 1 }]]);

/** The load's event, with a `url` that fails the test when any part of it is read. */
function runLoad(admitted = true) {
  const url = new Proxy(new URL('http://localhost/admin/questions?status=draft'), {
    get: (_target, property) => {
      throw new Error(`the load read url.${String(property)}`);
    }
  });
  const event = { fetch, locals: {}, parent: async () => ({ admitted }), url };
  return load(event as unknown as Parameters<typeof load>[0]);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listQuestionsAndCategories.mockResolvedValue({ type: 'success', categories: CATEGORIES, questions: QUESTIONS });
  mocks.getQuestionAnswerCounts.mockResolvedValue({ type: 'success', counts: COUNTS });
  mocks.listQuestionAiDrafts.mockResolvedValue({ type: 'success', questions: [] });
});

describe('questions list load', () => {
  it('not admitted → no call and no data', async () => {
    const data = await runLoad(false);
    expect(data).toEqual({ categories: [], questions: [], counts: null, drafts: [], error: false });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
    expect(mocks.createDataProvider).not.toHaveBeenCalled();
    expect(mocks.listQuestionsAndCategories).not.toHaveBeenCalled();
    expect(mocks.getQuestionAnswerCounts).not.toHaveBeenCalled();
  });

  it('passes the rows through untouched and the counts as a plain object', async () => {
    const data = await runLoad();
    expect(data.categories).toBe(CATEGORIES);
    expect(data.questions).toBe(QUESTIONS);
    expect(data.questions[0].updated_at).toBe(VERSION);
    expect(data.counts).toEqual({ [QUESTION_ID]: { candidates: 3, organizations: 1 } });
    expect(data.counts).not.toBeInstanceOf(Map);
    expect(data.error).toBe(false);
    expect(mocks.listQuestionsAndCategories).toHaveBeenCalledTimes(1);
    expect(mocks.getQuestionAnswerCounts).toHaveBeenCalledTimes(1);
    expect(Object.keys(data).sort()).toEqual(['categories', 'counts', 'drafts', 'error', 'questions']);
    expect(mocks.createDataProvider).not.toHaveBeenCalled();
  });

  it('counts failure keeps the list', async () => {
    mocks.getQuestionAnswerCounts.mockResolvedValue({ type: 'failure' });
    const data = await runLoad();
    expect(data.counts).toBeNull();
    expect(data.categories).toBe(CATEGORIES);
    expect(data.questions).toBe(QUESTIONS);
    expect(data.error).toBe(false);
  });

  it('answers the drafts of every kind, and undefined when they cannot be read', async () => {
    const ai = { approved: false };
    mocks.listQuestionAiDrafts.mockResolvedValue({
      type: 'success',
      questions: [
        {
          questionId: QUESTION_ID,
          name: QUESTIONS[0].name,
          version: VERSION,
          drafts: {
            arguments: { en: [{ type: 'likertPros', arguments: [{ id: '1', content: 'For' }], ai }] },
            infoSections: { en: [{ title: 'Info', content: 'Text', ai }] },
            terms: { en: [{ triggers: ['tax'], content: 'A payment', ai }] }
          }
        }
      ]
    });
    expect((await runLoad()).drafts?.map(({ kind }) => kind)).toEqual(['arguments', 'infoSections', 'terms']);
    mocks.listQuestionAiDrafts.mockResolvedValue({ type: 'failure' });
    const data = await runLoad();
    expect(data.drafts).toBeUndefined();
    expect(data.error).toBe(false);
  });

  it('rows failure → error without throwing', async () => {
    mocks.listQuestionsAndCategories.mockResolvedValue({ type: 'failure' });
    const data = await runLoad();
    expect(data.error).toBe(true);
    expect(data.categories).toEqual([]);
    expect(data.questions).toEqual([]);
  });
});
