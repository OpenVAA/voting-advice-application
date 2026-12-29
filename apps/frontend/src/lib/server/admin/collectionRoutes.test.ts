/**
 * The loads the pages of a described collection export: the query and the row the address names.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeWriter, ROW_1, SAMPLES } from '#lib/admin/collections/fixtures/sampleCollection.ts';

const mocks = vi.hoisted(() => ({ writer: vi.fn() }));

vi.mock('#lib/api/adminWriter.ts', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  createAdminWriter: mocks.writer
}));
vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getLocale: () => 'en'
}));

const { collectionListLoad, collectionNewLoad, collectionRowLoad } = await import('./collectionRoutes');
const testUtils = await import('#lib/server/i18n/requestScope.testUtils.ts');

/** Run a callback as a request to a project in English and Finnish. */
function inProject<TResult>(callback: () => TResult): TResult {
  return testUtils.inProject('en', ['en', 'fi'], callback);
}

beforeEach(() => {
  mocks.writer.mockReset().mockReturnValue(fakeWriter());
});

function eventOf(params: Record<string, string>) {
  return {
    params,
    url: new URL('http://localhost/admin/samples?sort=name'),
    locals: {},
    fetch: vi.fn(),
    parent: async () => ({ admitted: true, permissions: null })
  } as never;
}

describe('the pages of a described collection', () => {
  it('load the list by the address, a new row and the row the address names', async () => {
    expect((await inProject(() => collectionListLoad(SAMPLES)(eventOf({})))).query.sort?.column).toBe('name');
    expect((await inProject(() => collectionNewLoad(SAMPLES)(eventOf({})))).row).toBeNull();
    expect((await inProject(() => collectionRowLoad(SAMPLES)(eventOf({ id: ROW_1 })))).row?.id).toBe(ROW_1);
  });

  it('serve the collection that the address names', async () => {
    const of = vi.fn(() => SAMPLES);
    const entity = { entityType: 'candidate', entityId: ROW_1 };
    expect((await inProject(() => collectionRowLoad(of, 'entityId')(eventOf(entity)))).row?.id).toBe(ROW_1);
    expect(of).toHaveBeenCalledWith(entity);
  });
});
