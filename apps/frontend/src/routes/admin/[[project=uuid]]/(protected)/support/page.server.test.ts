/**
 * The Support page's load: admission, the parsed query passed to the writer, and a refused or failed read.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupportTicketsPage } from '@openvaa/app-shared';

const mocks = vi.hoisted(() => {
  const listSupportTickets = vi.fn();
  return { listSupportTickets, createAdminWriter: vi.fn(() => ({ listSupportTickets })) };
});

vi.mock('#lib/api/adminWriter.ts', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  createAdminWriter: mocks.createAdminWriter
}));

const { load } = await import('./+page.server');

const TICKET = '11111111-1111-4111-8111-111111111111';

const PAGE: SupportTicketsPage = {
  rows: [],
  total: 0,
  may_resolve: true,
  opted_in: false,
  may_opt_in: true,
  default_locale: 'en'
};

/** Run the load for a search string with the given admission. */
function run(search: string, admitted: boolean) {
  const event = {
    fetch,
    locals: {},
    parent: async () => ({ admitted }),
    url: new URL(`http://localhost/admin/support${search}`)
  };
  return load(event as unknown as Parameters<typeof load>[0]);
}

beforeEach(() => {
  mocks.listSupportTickets.mockReset();
  mocks.createAdminWriter.mockClear();
});

describe('the Support load', () => {
  it('answers a user the layout does not admit with no page and makes no call', async () => {
    expect(await run('?status=spam', false)).toEqual({ query: { status: 'spam', page: 1 }, page: null, error: false });
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });

  it('passes the parsed query to the writer and answers the page', async () => {
    mocks.listSupportTickets.mockResolvedValue({ type: 'success', page: PAGE });
    const data = await run('?status=all&category=results&q=Tulos&page=2', true);
    expect(mocks.listSupportTickets).toHaveBeenCalledWith({ status: 'all', category: 'results', q: 'Tulos', page: 2 });
    expect(data).toEqual({
      query: { status: 'all', category: 'results', q: 'Tulos', page: 2 },
      page: PAGE,
      error: false
    });
  });

  it('searches for the ticket the address opens', async () => {
    mocks.listSupportTickets.mockResolvedValue({ type: 'success', page: PAGE });
    await run(`?ticket=${TICKET}`, true);
    expect(mocks.listSupportTickets).toHaveBeenCalledWith({ status: 'all', q: TICKET, page: 1, ticket: TICKET });
  });

  it('never lets an unknown or hostile parameter reach the writer', async () => {
    mocks.listSupportTickets.mockResolvedValue({ type: 'success', page: PAGE });
    await run('?status=bogus&page=-1&limit=1000&offset=9&p_project_id=other', true);
    expect(mocks.listSupportTickets).toHaveBeenCalledWith({ status: 'open', page: 1 });
  });

  it.each(['forbidden', 'invalid', 'failure'])('answers a %s read with no page and error', async (type) => {
    mocks.listSupportTickets.mockResolvedValue({ type });
    expect(await run('', true)).toEqual({ query: { status: 'open', page: 1 }, page: null, error: true });
  });
});
