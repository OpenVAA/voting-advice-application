/**
 * The question editor page's load: no read for a user the protected layout does not admit; the question, the categories and the answer counts as the editor's server logic gives them, or a 404 or a logged 500.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AppShared from '@openvaa/app-shared';

const mocks = vi.hoisted(() => {
  const writer = {};
  return {
    writer,
    createAdminWriter: vi.fn(() => writer),
    loadQuestionEditor: vi.fn(),
    logError: vi.fn()
  };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));
vi.mock('#lib/server/admin/questionEditor.ts', () => ({
  loadQuestionEditor: mocks.loadQuestionEditor
}));
vi.mock('@openvaa/app-shared', async (importOriginal) => {
  const original = await importOriginal<typeof AppShared>();
  return { ...original, log: { ...original.log, error: mocks.logError } };
});

const { load } = await import('./+page.server');
const { t } = await import('#lib/i18n/index.ts');

const QUESTION_ID = '22222222-2222-4222-8222-222222222222';
const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
const VERSION = '2026-12-14T10:00:00.123456+00:00';

const QUESTION = {
  id: QUESTION_ID,
  external_id: 'question-abcdefghij',
  name: { en: 'Should taxes rise? Secret row text' },
  short_name: null,
  info: null,
  election_ids: null,
  constituency_ids: null,
  entity_type: null,
  sort_order: 2,
  draft: true,
  updated_at: VERSION,
  category_id: CATEGORY_ID,
  type: 'text',
  choices: null,
  custom_data: null,
  allow_open: null,
  required: null
};

const CATEGORIES = [
  {
    id: CATEGORY_ID,
    external_id: 'category-abcdefghij',
    name: { en: 'Economy' },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: 1,
    draft: true,
    updated_at: VERSION,
    category_type: 'opinion'
  }
];

const COUNTS = { candidates: 3, organizations: 1 };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.loadQuestionEditor.mockResolvedValue({
    type: 'ok',
    question: QUESTION,
    categories: CATEGORIES,
    counts: COUNTS,
    scaleQuestions: [],
    initialCategoryId: null
  });
});

function runLoad(admitted = true) {
  const event = { fetch, locals: {}, params: { questionId: QUESTION_ID }, parent: async () => ({ admitted }) };
  return load(event as unknown as Parameters<typeof load>[0]);
}

describe('question editor load', () => {
  it('not admitted → nothing, and no writer and no read', async () => {
    expect(await runLoad(false)).toEqual({ question: null, categories: [], counts: null, scaleQuestions: [] });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
    expect(mocks.loadQuestionEditor).not.toHaveBeenCalled();
  });

  it('answers the question as read, the categories and the counts and no session', async () => {
    const data = await runLoad();
    expect(data).toEqual({ question: QUESTION, categories: CATEGORIES, counts: COUNTS, scaleQuestions: [] });
    expect(data.question?.updated_at).toBe(VERSION);
    expect(Object.keys(data).sort()).toEqual(['categories', 'counts', 'question', 'scaleQuestions']);
    expect(mocks.loadQuestionEditor).toHaveBeenCalledWith({
      writer: mocks.writer,
      questionId: QUESTION_ID,
      categoryParam: null
    });
  });

  it('counts that could not be read load as null', async () => {
    mocks.loadQuestionEditor.mockResolvedValue({
      type: 'ok',
      question: QUESTION,
      categories: CATEGORIES,
      counts: null,
      scaleQuestions: [],
      initialCategoryId: null
    });
    expect((await runLoad()).counts).toBeNull();
  });

  it('not found → 404 with the catalogue message', async () => {
    mocks.loadQuestionEditor.mockResolvedValue({ type: 'not-found' });
    await expect(runLoad()).rejects.toMatchObject({ status: 404, body: { message: t('error.404') } });
  });

  it('a failed read → 500, logged without any row text', async () => {
    mocks.loadQuestionEditor.mockResolvedValueOnce({ type: 'failure' });
    await expect(runLoad()).rejects.toMatchObject({ status: 500, body: { message: t('error.500') } });
    expect(mocks.logError).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(mocks.logError.mock.calls)).not.toContain('Secret row text');
    expect(JSON.stringify(mocks.logError.mock.calls)).not.toContain(QUESTION_ID);
  });
});
