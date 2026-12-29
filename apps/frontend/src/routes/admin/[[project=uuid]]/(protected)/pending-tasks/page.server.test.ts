/**
 * The pending-tasks load: admission, the parsed query passed to the writer as it is, a failed read, and `mayResolve` from the database's answer, the nomination rows and the name changes each by its own flag.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PendingTasksPage } from '@openvaa/app-shared';

const mocks = vi.hoisted(() => {
  const listPendingTasks = vi.fn();
  return { listPendingTasks, createAdminWriter: vi.fn(() => ({ listPendingTasks })) };
});

vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: mocks.createAdminWriter }));

const { load } = await import('./+page.server');

const ELECTION = '11111111-1111-4111-8111-111111111111';

const PAGE: PendingTasksPage = {
  rows: [],
  total: 0,
  may_resolve_nominations: true,
  may_resolve_names: true,
  default_locale: 'en',
  elections: []
};

/** Run the load for a search string with the given admission. */
function run(search: string, admitted: boolean) {
  const event = {
    fetch,
    locals: {},
    parent: async () => ({ admitted }),
    url: new URL(`http://localhost/admin/pending-tasks${search}`)
  };
  return load(event as unknown as Parameters<typeof load>[0]);
}

beforeEach(() => {
  mocks.listPendingTasks.mockReset();
  mocks.createAdminWriter.mockClear();
});

describe('the pending-tasks load', () => {
  it('answers a user the layout does not admit with no page and makes no call', async () => {
    expect(await run('?kind=provisional', false)).toEqual({
      query: { kind: 'provisional', page: 1 },
      page: null,
      mayResolve: { nominations: false, names: false },
      error: false
    });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });

  it('passes the parsed query to the writer and answers the page with its rights', async () => {
    mocks.listPendingTasks.mockResolvedValue({ type: 'success', page: { ...PAGE, may_resolve_nominations: false } });
    const data = await run(`?kind=name-change&election=${ELECTION}&q=Uusi&page=2`, true);
    expect(mocks.listPendingTasks).toHaveBeenCalledWith({
      kind: 'name-change',
      election: ELECTION,
      q: 'Uusi',
      page: 2
    });
    expect(data).toEqual({
      query: { kind: 'name-change', election: ELECTION, q: 'Uusi', page: 2 },
      page: { ...PAGE, may_resolve_nominations: false },
      mayResolve: { nominations: false, names: true },
      error: false
    });
  });

  it('answers both rights when the database does', async () => {
    mocks.listPendingTasks.mockResolvedValue({ type: 'success', page: PAGE });
    const data = await run('', true);
    expect(data.mayResolve).toEqual({ nominations: true, names: true });
  });

  it('never lets an unknown or hostile parameter reach the writer', async () => {
    mocks.listPendingTasks.mockResolvedValue({ type: 'success', page: PAGE });
    await run('?kind=bogus&election=x&page=-1&limit=1000&offset=9&p_project_id=other', true);
    expect(mocks.listPendingTasks).toHaveBeenCalledWith({ page: 1 });
  });

  it('answers a failed read with no page and error', async () => {
    mocks.listPendingTasks.mockResolvedValue({ type: 'failure' });
    expect(await run('', true)).toEqual({
      query: { page: 1 },
      page: null,
      mayResolve: { nominations: false, names: false },
      error: true
    });
  });
});
