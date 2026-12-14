/**
 * The questions list's load: no read for a user the protected layout does not admit; for an admitted admin the project's categories and questions as the writer read them, the answer counts as a plain object, the parsed filter query, and the elections with their constituency ids and the constituencies in the request locale. A counts failure keeps the list; a rows failure answers `error` without throwing.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const readQuestionManagement = vi.fn();
  const questionAnswerCounts = vi.fn();
  const getElectionData = vi.fn();
  const getConstituencyData = vi.fn();
  return {
    readQuestionManagement,
    questionAnswerCounts,
    getElectionData,
    getConstituencyData,
    createAdminWriter: vi.fn(() => ({ readQuestionManagement, questionAnswerCounts })),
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

  it('a failed election or constituency read leaves the filters empty and keeps the list', async () => {
    mocks.getConstituencyData.mockRejectedValue(new Error('down'));
    const data = await runLoad();
    expect(data.elections).toEqual([]);
    expect(data.constituencies).toEqual([]);
    expect(data.questions).toBe(QUESTIONS);
    expect(data.error).toBe(false);
  });
});
