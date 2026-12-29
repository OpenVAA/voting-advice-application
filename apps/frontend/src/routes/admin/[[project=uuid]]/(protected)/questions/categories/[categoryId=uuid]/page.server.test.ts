/**
 * The category page's load: no read for a user the protected layout does not admit; the category exactly as the writer read it and its answer total, or a 404.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const getQuestionCategory = vi.fn();
  const getQuestionAnswerCounts = vi.fn();
  return {
    getQuestionCategory,
    getQuestionAnswerCounts,
    createAdminWriter: vi.fn(() => ({ getQuestionCategory, getQuestionAnswerCounts }))
  };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));
vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getLocale: () => 'en'
}));

const { load } = await import('./+page.server');
const { t } = await import('#lib/i18n/index.ts');

const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
const QUESTION_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_QUESTION_ID = '33333333-3333-4333-8333-333333333333';
const VERSION = '2026-12-14T10:00:00.123456+00:00';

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

const QUESTIONS = [{ id: QUESTION_ID }, { id: OTHER_QUESTION_ID }];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getQuestionCategory.mockReset();
  mocks.getQuestionCategory.mockResolvedValue({ type: 'success', category: storedCategory(), questions: QUESTIONS });
  mocks.getQuestionAnswerCounts.mockResolvedValue({
    type: 'success',
    counts: new Map([
      [QUESTION_ID, { candidates: 3, organizations: 1 }],
      [OTHER_QUESTION_ID, { candidates: 2, organizations: 0 }],
      ['77777777-7777-4777-8777-777777777777', { candidates: 50, organizations: 5 }]
    ])
  });
});

function runLoad(admitted = true) {
  const event = { fetch, locals: {}, params: { categoryId: CATEGORY_ID }, parent: async () => ({ admitted }) };
  return load(event as unknown as Parameters<typeof load>[0]);
}

describe('category load', () => {
  it('not admitted → no call and no category', async () => {
    expect(await runLoad(false)).toEqual({ category: null, answerTotal: null });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });

  it('answers the category as read, its microsecond version byte-identical, and the answer total of its questions', async () => {
    const data = await runLoad();
    expect(data).toEqual({ category: storedCategory(), answerTotal: 6 });
    expect(data.category?.updated_at).toBe(VERSION);
    expect(mocks.getQuestionCategory).toHaveBeenCalledWith(CATEGORY_ID);
  });

  it('an empty category has an answer total of 0', async () => {
    mocks.getQuestionCategory.mockResolvedValue({ type: 'success', category: storedCategory(), questions: [] });
    expect((await runLoad()).answerTotal).toBe(0);
  });

  it('failed counts → answerTotal null and the page still loads; a question without a count has no answers', async () => {
    mocks.getQuestionAnswerCounts.mockResolvedValueOnce({ type: 'failure' });
    const failed = await runLoad();
    expect(failed.answerTotal).toBeNull();
    expect(failed.category).toEqual(storedCategory());
    mocks.getQuestionAnswerCounts.mockResolvedValueOnce({
      type: 'success',
      counts: new Map([[QUESTION_ID, { candidates: 3, organizations: 1 }]])
    });
    expect((await runLoad()).answerTotal).toBe(4);
  });

  it('not found → 404 with the catalogue message', async () => {
    mocks.getQuestionCategory.mockResolvedValue({ type: 'not-found' });
    await expect(runLoad()).rejects.toMatchObject({ status: 404, body: { message: t('error.404') } });
  });

  it('a failed category read → 500', async () => {
    mocks.getQuestionCategory.mockResolvedValueOnce({ type: 'failure' });
    await expect(runLoad()).rejects.toMatchObject({ status: 500, body: { message: t('error.500') } });
  });
});
