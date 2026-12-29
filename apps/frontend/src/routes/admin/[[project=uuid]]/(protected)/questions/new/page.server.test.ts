/**
 * The new-question page's load: no read for a user the protected layout does not admit; the project's categories and the category named by `category`, preselected only when it is one of the project's; a 500 when the categories cannot be read.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AppShared from '@openvaa/app-shared';

const mocks = vi.hoisted(() => {
  const writer = { listQuestionCategories: vi.fn() };
  return {
    writer,
    createAdminWriter: vi.fn(() => writer),
    logError: vi.fn()
  };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));
vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getLocale: () => 'en'
}));
vi.mock('@openvaa/app-shared', async (importOriginal) => {
  const original = await importOriginal<typeof AppShared>();
  return { ...original, log: { ...original.log, error: mocks.logError } };
});

const { load } = await import('./+page.server');
const { t } = await import('#lib/i18n/index.ts');

const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
const FOREIGN_ID = '99999999-9999-4999-8999-999999999999';
const VERSION = '2026-12-14T10:00:00.123456+00:00';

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

beforeEach(() => {
  vi.clearAllMocks();
  mocks.writer.listQuestionCategories.mockReset();
  mocks.writer.listQuestionCategories.mockResolvedValue({ type: 'success', categories: CATEGORIES });
});

function runLoad(query = '', admitted = true) {
  const event = {
    fetch,
    locals: {},
    url: new URL(`http://localhost/admin/questions/new${query}`),
    parent: async () => ({ admitted })
  };
  return load(event as unknown as Parameters<typeof load>[0]);
}

describe('new question load', () => {
  it('not admitted → no call and no categories', async () => {
    expect(await runLoad(`?category=${CATEGORY_ID}`, false)).toEqual({ categories: [], initialCategoryId: null });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });

  it('answers the categories, preselecting the category the address names', async () => {
    expect(await runLoad(`?category=${CATEGORY_ID}`)).toEqual({
      categories: CATEGORIES,
      initialCategoryId: CATEGORY_ID
    });
  });

  it("preselects nothing without a category, or for one that is not among the project's", async () => {
    expect((await runLoad()).initialCategoryId).toBeNull();
    expect((await runLoad(`?category=${FOREIGN_ID}`)).initialCategoryId).toBeNull();
    expect((await runLoad('?category=not-a-uuid')).initialCategoryId).toBeNull();
  });

  it('a failed category read → a logged 500, never a form without its categories', async () => {
    mocks.writer.listQuestionCategories.mockResolvedValue({ type: 'failure' });
    await expect(runLoad()).rejects.toMatchObject({ status: 500, body: { message: t('error.500') } });
    expect(mocks.logError).toHaveBeenCalled();
  });
});
