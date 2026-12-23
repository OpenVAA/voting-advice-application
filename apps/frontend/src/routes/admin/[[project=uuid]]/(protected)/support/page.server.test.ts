/**
 * The Support page's load: admission, the parsed query passed to the writer, and a refused or failed read. Its three actions, `resolve`, `deleteTickets` and `optIn`: the admin gate before the form is read, the bounds of each posted field checked before any call, and the writer's refusals.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupportTicketsPage } from '@openvaa/app-shared';

const mocks = vi.hoisted(() => {
  const listSupportTickets = vi.fn();
  const resolveSupportTickets = vi.fn();
  const deleteSupportTickets = vi.fn();
  const setAdminContactOptIn = vi.fn();
  const requireAdminIdentity = vi.fn();
  return {
    listSupportTickets,
    resolveSupportTickets,
    deleteSupportTickets,
    setAdminContactOptIn,
    requireAdminIdentity,
    createAdminWriter: vi.fn(() => ({
      listSupportTickets,
      resolveSupportTickets,
      deleteSupportTickets,
      setAdminContactOptIn
    }))
  };
});

vi.mock('#lib/api/adminWriter.ts', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  createAdminWriter: mocks.createAdminWriter
}));
vi.mock('#lib/server/admin/requireAdminIdentity.ts', () => ({ requireAdminIdentity: mocks.requireAdminIdentity }));

const { actions, load } = await import('./+page.server');

const TICKET = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const VERSION = '"2026-12-18T10:00:00.123456+00:00"';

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

type ActionName = keyof typeof actions;

/** Post an action with the given fields, recording when the form is read. */
async function post(name: ActionName, fields: Record<string, string>, order: Array<string> = []) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const event = {
    fetch,
    locals: {},
    request: {
      formData: async () => {
        order.push('formData');
        return form;
      }
    }
  };
  return actions[name](event as unknown as Parameters<(typeof actions)[ActionName]>[0]);
}

beforeEach(() => {
  for (const mock of [
    mocks.listSupportTickets,
    mocks.resolveSupportTickets,
    mocks.deleteSupportTickets,
    mocks.setAdminContactOptIn,
    mocks.requireAdminIdentity
  ])
    mock.mockReset();
  mocks.createAdminWriter.mockClear();
  mocks.requireAdminIdentity.mockResolvedValue({ outcome: 'allowed' });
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
    expect(mocks.listSupportTickets).toHaveBeenCalledWith({ status: 'open', q: TICKET, page: 1, ticket: TICKET });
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

const VALID: Record<ActionName, Record<string, string>> = {
  resolve: { items: JSON.stringify([{ id: TICKET, version: VERSION }]), status: 'resolved', note: '' },
  deleteTickets: { ids: JSON.stringify([TICKET]) },
  optIn: { optIn: 'true' }
};

describe.each(Object.keys(VALID) as Array<ActionName>)('the %s action', (name) => {
  it.each([
    ['unauthenticated', 401],
    ['forbidden', 403]
  ])('runs the admin gate before the form is read and answers %s with %i', async (outcome, status) => {
    const order: Array<string> = [];
    mocks.requireAdminIdentity.mockImplementation(async () => {
      order.push('gate');
      return { outcome };
    });
    expect(await post(name, VALID[name], order)).toMatchObject({ status, data: { type: 'error' } });
    expect(order).toEqual(['gate']);
    expect(mocks.createAdminWriter).not.toHaveBeenCalled();
  });
});

describe('the resolve action', () => {
  const item = { id: TICKET, version: VERSION };

  it.each([
    ['a missing items field', { status: 'resolved' }],
    ['items that are not JSON', { items: '[{', status: 'resolved' }],
    ['no items', { items: '[]', status: 'resolved' }],
    ['an object instead of a list', { items: JSON.stringify(item), status: 'resolved' }],
    ['an id that is not a uuid', { items: JSON.stringify([{ ...item, id: 'x' }]), status: 'resolved' }],
    ['an empty version', { items: JSON.stringify([{ ...item, version: '' }]), status: 'resolved' }],
    [
      'an item with a key it does not take',
      { items: JSON.stringify([{ ...item, project_id: OTHER }]), status: 'resolved' }
    ],
    ['more than 50 items', { items: JSON.stringify(Array.from({ length: 51 }, () => item)), status: 'resolved' }],
    ['an unknown status', { items: JSON.stringify([item]), status: 'closed' }],
    ['a missing status', { items: JSON.stringify([item]) }],
    ['a note over 2000 characters', { items: JSON.stringify([item]), status: 'resolved', note: 'x'.repeat(2001) }]
  ])('answers 400 for %s and makes no call', async (_, fields) => {
    expect(await post('resolve', fields)).toMatchObject({ status: 400, data: { type: 'error' } });
    expect(mocks.resolveSupportTickets).not.toHaveBeenCalled();
  });

  it('resolves the items as posted, with the note, and answers done', async () => {
    const results = [{ id: TICKET, outcome: 'done' }];
    mocks.resolveSupportTickets.mockResolvedValue({ type: 'success', results });
    expect(await post('resolve', { ...VALID.resolve, note: ' Answered by mail. ' })).toEqual({ type: 'done', results });
    expect(mocks.resolveSupportTickets).toHaveBeenCalledWith([item], 'resolved', 'Answered by mail.');
  });

  it('passes no note for a blank one', async () => {
    mocks.resolveSupportTickets.mockResolvedValue({ type: 'success', results: [] });
    await post('resolve', { ...VALID.resolve, status: 'open', note: '   ' });
    expect(mocks.resolveSupportTickets).toHaveBeenCalledWith([item], 'open', undefined);
  });

  it.each([
    ['forbidden', 403],
    ['invalid', 400],
    ['failure', 500]
  ])('answers %s from the writer with %i', async (type, status) => {
    mocks.resolveSupportTickets.mockResolvedValue({ type });
    expect(await post('resolve', VALID.resolve)).toMatchObject({ status, data: { type: 'error' } });
  });
});

describe('the deleteTickets action', () => {
  it.each([
    ['a missing ids field', {}],
    ['ids that are not JSON', { ids: '[' }],
    ['no ids', { ids: '[]' }],
    ['an id that is not a uuid', { ids: JSON.stringify(['x']) }],
    ['more than 50 ids', { ids: JSON.stringify(Array.from({ length: 51 }, () => TICKET)) }]
  ])('answers 400 for %s and makes no call', async (_, fields) => {
    expect(await post('deleteTickets', fields)).toMatchObject({ status: 400, data: { type: 'error' } });
    expect(mocks.deleteSupportTickets).not.toHaveBeenCalled();
  });

  it('deletes the tickets posted and answers how many', async () => {
    mocks.deleteSupportTickets.mockResolvedValue({ type: 'success', deleted: 2 });
    expect(await post('deleteTickets', { ids: JSON.stringify([TICKET, OTHER]) })).toEqual({ type: 'done', deleted: 2 });
    expect(mocks.deleteSupportTickets).toHaveBeenCalledWith([TICKET, OTHER]);
  });

  it.each([
    ['forbidden', 403],
    ['invalid', 400],
    ['failure', 500]
  ])('answers %s from the writer with %i', async (type, status) => {
    mocks.deleteSupportTickets.mockResolvedValue({ type });
    expect(await post('deleteTickets', VALID.deleteTickets)).toMatchObject({ status, data: { type: 'error' } });
  });
});

describe('the optIn action', () => {
  it.each([
    ['a missing field', {}],
    ['a value other than true or false', { optIn: 'yes' }]
  ])('answers 400 for %s and makes no call', async (_, fields) => {
    expect(await post('optIn', fields)).toMatchObject({ status: 400, data: { type: 'error' } });
    expect(mocks.setAdminContactOptIn).not.toHaveBeenCalled();
  });

  it.each([
    ['true', true],
    ['false', false]
  ])('records %s and answers it', async (field, optedIn) => {
    mocks.setAdminContactOptIn.mockResolvedValue({ type: 'success' });
    expect(await post('optIn', { optIn: field })).toEqual({ type: 'done', optedIn });
    expect(mocks.setAdminContactOptIn).toHaveBeenCalledWith(optedIn);
  });

  it.each([
    ['forbidden', 403],
    ['invalid', 400],
    ['failure', 500]
  ])('answers %s from the writer with %i', async (type, status) => {
    mocks.setAdminContactOptIn.mockResolvedValue({ type });
    expect(await post('optIn', VALID.optIn)).toMatchObject({ status, data: { type: 'error' } });
  });
});
