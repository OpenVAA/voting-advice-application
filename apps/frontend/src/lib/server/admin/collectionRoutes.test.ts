/**
 * The loads and actions the pages of a described collection export: the admin gate before anything is read, the row the address names, and the redirect after a create.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fakeWriter,
  ROW_1,
  SAMPLE_DELETION,
  SAMPLE_TRANSFER,
  SAMPLES
} from '#lib/admin/collections/fixtures/sampleCollection.ts';

const PROJECT_ID = '00000000-0000-0000-0000-000000000002';

const mocks = vi.hoisted(() => ({ writer: vi.fn(), requireAdminIdentity: vi.fn() }));

vi.mock('#lib/api/adminWriter.ts', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  createAdminWriter: mocks.writer
}));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({ requireAdminIdentity: mocks.requireAdminIdentity }));
vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getLocale: () => 'en'
}));

const { collectionListRoute, collectionNewRoute, collectionRowRoute } = await import('./collectionRoutes');
const testUtils = await import('#lib/server/i18n/requestScope.testUtils.ts');

/** Run a callback as a request to a project in English and Finnish. */
function inProject<TResult>(callback: () => TResult): TResult {
  return testUtils.inProject('en', ['en', 'fi'], callback);
}

let writer: ReturnType<typeof fakeWriter>;

beforeEach(() => {
  writer = fakeWriter();
  mocks.writer.mockReset().mockReturnValue(writer);
  mocks.requireAdminIdentity.mockReset().mockResolvedValue({ outcome: 'allowed' });
});

function eventOf(params: Record<string, string>, fields: Record<string, string> = {}) {
  const url = new URL('http://localhost/admin/samples?sort=name');
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  return {
    params,
    url,
    locals: {},
    fetch: vi.fn(),
    request: new Request(url, { method: 'POST', body }),
    parent: async () => ({ admitted: true, permissions: null })
  } as never;
}

describe('the pages of a described collection', () => {
  const list = collectionListRoute(SAMPLES, SAMPLE_TRANSFER, async () => ({
    type: 'imported',
    created: 0,
    updated: 0
  }));
  const create = collectionNewRoute(SAMPLES, 'AdminAppElections');
  const row = collectionRowRoute(SAMPLES);

  it('load the list by the address, a new row and the row the address names', async () => {
    expect((await inProject(() => list.load(eventOf({})))).query.sort?.column).toBe('name');
    expect((await inProject(() => create.load(eventOf({})))).row).toBeNull();
    expect((await inProject(() => row.load(eventOf({ id: ROW_1 })))).row?.id).toBe(ROW_1);
  });

  it('run no action for a caller the gate refuses', async () => {
    mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'forbidden' });
    const actions = [...Object.values(list.actions), ...Object.values(create.actions), ...Object.values(row.actions)];
    for (const action of actions)
      expect(await inProject(async () => action(eventOf({ id: ROW_1 })))).toMatchObject({ status: 403 });
    expect(mocks.writer).not.toHaveBeenCalled();
  });

  it('return to the list of the same project after a create, and stay on the page after a refusal', async () => {
    const valid = { 'name.en': 'Oak', status: 'open' };
    await expect(
      inProject(async () => create.actions.save(eventOf({ project: PROJECT_ID }, valid)))
    ).rejects.toMatchObject({ status: 303, location: `/admin/${PROJECT_ID}/elections?created=new` });
    expect(await inProject(async () => create.actions.save(eventOf({}, {})))).toMatchObject({ status: 422 });
  });

  it('delete the row the address names', async () => {
    const fields = { expected: JSON.stringify(SAMPLE_DELETION) };
    expect(await inProject(async () => row.actions.delete(eventOf({ id: ROW_1 }, fields)))).toEqual({
      type: 'deleted'
    });
    expect(writer.deleteCollectionRow).toHaveBeenCalledWith('alliances', ROW_1, SAMPLE_DELETION);
  });

  it('serve the collection that the address names, and open the page of a new row', async () => {
    const of = vi.fn(() => SAMPLES);
    const entity = { entityType: 'candidate', entityId: ROW_1 };
    const edit = collectionRowRoute(of, 'entityId');
    expect((await inProject(() => edit.load(eventOf(entity)))).row?.id).toBe(ROW_1);
    expect(of).toHaveBeenCalledWith(entity);
    const added = collectionNewRoute(of, (entityId) => ({
      route: 'AdminAppContestantEdit',
      entityType: 'candidate',
      entityId
    }));
    await expect(
      inProject(async () => added.actions.save(eventOf(entity, { 'name.en': 'Oak', status: 'open' })))
    ).rejects.toMatchObject({ status: 303, location: '/admin/contestants/candidate/new/edit?created=new' });
  });
});
