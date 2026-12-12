/**
 * The pending-tasks layout load: admission, the parent lists read only for a user who holds `nomination.confirm`, a list that could not be read, and no read of the URL.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const callerMayOnProject = vi.fn();
  const listParentEntities = vi.fn();
  return {
    callerMayOnProject,
    listParentEntities,
    createAdminWriter: vi.fn(() => ({ callerMayOnProject, listParentEntities }))
  };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));

const { load } = await import('./+layout.server');

const PARTIES = [{ id: 'p1', name: { en: 'Party' } }];
const ALLIANCES = [{ id: 'a1', name: null }];

/** Run the load with the given admission. The event has no `url`, `route` or `params`, so a read of them throws. */
function run(admitted: boolean) {
  const event = { fetch, locals: {}, parent: async () => ({ admitted }) };
  return load(event as unknown as Parameters<typeof load>[0]);
}

beforeEach(() => {
  mocks.callerMayOnProject.mockReset();
  mocks.listParentEntities.mockReset();
  mocks.createAdminWriter.mockClear();
  mocks.callerMayOnProject.mockResolvedValue(true);
  mocks.listParentEntities.mockImplementation(async (kind: string) => ({
    type: 'success',
    entities: kind === 'organization' ? PARTIES : ALLIANCES
  }));
});

describe('the pending-tasks layout load', () => {
  it('answers a user the layout does not admit with no lists and makes no call', async () => {
    expect(await run(false)).toEqual({ parents: null });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });

  it('answers the parties and alliances to a user who may resolve nominations', async () => {
    expect(await run(true)).toEqual({ parents: { organization: PARTIES, alliance: ALLIANCES } });
    expect(mocks.callerMayOnProject).toHaveBeenCalledWith('nomination.confirm');
  });

  it('reads no list for a user who may not resolve nominations', async () => {
    mocks.callerMayOnProject.mockResolvedValue(false);
    expect(await run(true)).toEqual({ parents: null });
    expect(mocks.listParentEntities).not.toHaveBeenCalled();
  });

  it('answers no lists when either could not be read', async () => {
    mocks.listParentEntities.mockResolvedValueOnce({ type: 'success', entities: PARTIES });
    mocks.listParentEntities.mockResolvedValueOnce({ type: 'failure' });
    expect(await run(true)).toEqual({ parents: null });
  });
});
